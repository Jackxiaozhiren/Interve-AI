/**
 * App-thread half of the browser execution sandbox.
 *
 * Design constraints, in priority order:
 *
 * 1. **Nothing loads until the candidate presses Run.** The engines are static
 *    workers under `/public/workers` (see the header there), so they are not
 *    part of any page chunk: `/`, `/cases` and every non-coding interview ship
 *    exactly the bytes they shipped before this module existed.
 * 2. **A runaway script cannot hang the tab.** Every run is bounded by
 *    `SANDBOX_TIMEOUT_MS`; on expiry the worker is *terminated* (not politely
 *    asked to stop — a busy loop never returns to the event loop) and the next
 *    run gets a fresh worker.
 * 3. **Failure degrades, never blocks.** WebAssembly missing, CSP refusing the
 *    CDN, offline CI: the caller gets `unavailable` and falls back to the
 *    existing structured validator. A closed network must not cost a candidate
 *    the ability to run their answer.
 */
import {
  SANDBOX_TIMEOUT_MS,
  sanitizeSandboxResponse,
  type SandboxEngine,
  type SandboxProgress,
  type SandboxResult,
  type SandboxRunRequest,
} from "./protocol";
import type { DataTable, StructuredCheck } from "@/lib/code-check/types";

export const SANDBOX_WORKER_PATHS: Record<SandboxEngine, string> = {
  duckdb: "/workers/duckdb-worker.js",
  pyodide: "/workers/pyodide-worker.js",
};

export interface SandboxRunOptions {
  timeoutMs?: number;
  onProgress?: (progress: SandboxProgress) => void;
  /** Injected in tests; defaults to the global Worker constructor. */
  createWorker?: (url: string) => Worker;
}

export interface SandboxOutcome {
  /** Null when the engine could not start or the run timed out. */
  result: SandboxResult | null;
  timedOut: boolean;
  /** True when this environment cannot run an engine (no Worker / no Wasm / CSP). */
  unavailable: boolean;
  /** Why the engine was unavailable; shown once, not per run. */
  reason?: string;
}

/**
 * Capability probe. Deliberately synchronous and cheap: it must be callable
 * during render to decide whether to advertise "real execution" at all.
 */
export function sandboxCapability(): { supported: boolean; reason?: string } {
  if (typeof window === "undefined") return { supported: false, reason: "ssr" };
  if (typeof Worker === "undefined") return { supported: false, reason: "no-worker" };
  if (typeof WebAssembly !== "object" || typeof WebAssembly.instantiate !== "function") {
    return { supported: false, reason: "no-wasm" };
  }
  return { supported: true };
}

/** One worker per engine, kept warm between runs (engine load is the slow part). */
const pool = new Map<SandboxEngine, Worker>();
let requestSeq = 0;

function dispose(engine: SandboxEngine): void {
  const worker = pool.get(engine);
  pool.delete(engine);
  try {
    worker?.terminate();
  } catch {
    /* already dead */
  }
}

/** Test hook + "rebuild after timeout" primitive. */
export function disposeSandboxWorkers(): void {
  for (const engine of [...pool.keys()]) dispose(engine);
}

/**
 * Run one candidate buffer inside the engine's worker.
 *
 * The returned promise always resolves. Timeouts and engine failures are
 * outcomes, not exceptions, because every caller has a meaningful fallback and
 * an unhandled rejection here would surface as an unexplained console error in
 * the middle of an interview.
 */
export async function runInSandbox(
  engine: SandboxEngine,
  code: string,
  tables: DataTable[],
  checks: StructuredCheck[],
  options: SandboxRunOptions = {}
): Promise<SandboxOutcome> {
  const capability = sandboxCapability();
  if (!capability.supported) {
    return { result: null, timedOut: false, unavailable: true, reason: capability.reason };
  }

  const timeoutMs = Math.min(30_000, Math.max(1_000, options.timeoutMs ?? SANDBOX_TIMEOUT_MS));
  const requestId = `${engine}-${Date.now()}-${++requestSeq}`;
  const request: SandboxRunRequest = { kind: "run", requestId, engine, code, tables, checks };

  let worker: Worker;
  try {
    // Constructed here, from the path table, rather than inside a helper that
    // takes the URL as a parameter: the audio/privacy guard reads construction
    // sites, and a parameter is indistinguishable from an unchecked remote URL.
    worker =
      pool.get(engine) ??
      (options.createWorker
        ? options.createWorker(SANDBOX_WORKER_PATHS[engine])
        : new Worker(SANDBOX_WORKER_PATHS[engine], {
            type: "module",
            name: `interve-sandbox-${engine}`,
          }));
    pool.set(engine, worker);
  } catch (error) {
    return {
      result: null,
      timedOut: false,
      unavailable: true,
      reason: error instanceof Error ? error.message : "worker-spawn-failed",
    };
  }

  return new Promise<SandboxOutcome>((resolve) => {
    let settled = false;

    const finish = (outcome: SandboxOutcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      resolve(outcome);
    };

    const timer = setTimeout(() => {
      // Hard kill: this is the only reliable way to stop `while True:`.
      dispose(engine);
      finish({ result: null, timedOut: true, unavailable: false });
    }, timeoutMs);

    const onMessage = (event: MessageEvent) => {
      const message = sanitizeSandboxResponse(event.data);
      if (!message || message.requestId !== requestId) return;
      if (message.kind === "progress") {
        options.onProgress?.(message);
        return;
      }
      finish({ result: message, timedOut: false, unavailable: message.ok === false && message.unavailable === true });
    };

    const onError = (event: ErrorEvent) => {
      // A worker that throws on load (blocked CDN, syntax error) is dead for
      // this engine; drop it so the next attempt starts clean.
      dispose(engine);
      finish({
        result: null,
        timedOut: false,
        unavailable: true,
        reason: event.message || "worker-error",
      });
    };

    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    try {
      worker.postMessage(request);
    } catch (error) {
      dispose(engine);
      finish({
        result: null,
        timedOut: false,
        unavailable: true,
        reason: error instanceof Error ? error.message : "postMessage-failed",
      });
    }
  });
}
