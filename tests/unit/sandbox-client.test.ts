/**
 * The kill switch, tested.
 *
 * `SANDBOX_TIMEOUT_MS` is the only thing standing between a candidate's
 * `while True:` and a frozen interview tab, so the timeout path is worth proving
 * rather than assuming: the worker must be terminated (not asked nicely), the
 * pooled instance must be dropped so the next run starts clean, and the caller
 * must receive `timedOut` instead of an exception.
 *
 * The fake worker is a minimal event target — no threads, no DOM — because what
 * is under test is the client's lifecycle logic, not the browser.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

class FakeWorker {
  static instances: FakeWorker[] = [];
  static mode: "silent" | "respond" | "error" | "progress" = "silent";
  listeners = new Map<string, Set<(event: unknown) => void>>();
  terminated = false;
  posted: unknown[] = [];

  constructor(public url: string) {
    FakeWorker.instances.push(this);
  }
  addEventListener(type: string, fn: (event: unknown) => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(fn);
  }
  removeEventListener(type: string, fn: (event: unknown) => void) {
    this.listeners.get(type)?.delete(fn);
  }
  terminate() {
    this.terminated = true;
  }
  postMessage(message: unknown) {
    this.posted.push(message);
    const request = message as { requestId: string };
    if (FakeWorker.mode === "progress") {
      this.emit("message", {
        data: { kind: "progress", requestId: request.requestId, phase: "running", message: "go" },
      });
      return;
    }
    if (FakeWorker.mode === "respond") {
      this.emit("message", {
        data: {
          kind: "result",
          requestId: request.requestId,
          ok: true,
          engine: "duckdb-wasm",
          columns: ["x"],
          rows: [1],
          rowCount: 1,
          columnCount: 1,
          durationMs: 3,
          assertions: [],
        },
      });
      return;
    }
    if (FakeWorker.mode === "error") {
      this.emit("error", { message: "worker failed to start" });
    }
  }
  emit(type: string, event: unknown) {
    for (const fn of this.listeners.get(type) ?? []) fn(event);
  }
}

const originalWindow = (globalThis as { window?: unknown }).window;
const originalWorker = (globalThis as { Worker?: unknown }).Worker;
const originalWasm = (globalThis as { WebAssembly?: unknown }).WebAssembly;

beforeEach(async () => {
  FakeWorker.instances = [];
  FakeWorker.mode = "silent";
  (globalThis as { window?: unknown }).window = globalThis;
  (globalThis as { Worker?: unknown }).Worker = FakeWorker;
  (globalThis as { WebAssembly?: unknown }).WebAssembly = { instantiate: () => {} };
  const { disposeSandboxWorkers } = await import("@/lib/sandbox/client");
  disposeSandboxWorkers();
});

afterEach(async () => {
  const { disposeSandboxWorkers } = await import("@/lib/sandbox/client");
  disposeSandboxWorkers();
  (globalThis as { window?: unknown }).window = originalWindow;
  (globalThis as { Worker?: unknown }).Worker = originalWorker;
  (globalThis as { WebAssembly?: unknown }).WebAssembly = originalWasm;
});

describe("a run that never answers is killed, not waited on", () => {
  it("terminates the worker at the timeout and reports timedOut", async () => {
    const { runInSandbox } = await import("@/lib/sandbox/client");
    const started = Date.now();
    const outcome = await runInSandbox("duckdb", "SELECT 1", [], [], { timeoutMs: 1_000 });
    expect(outcome.timedOut).toBe(true);
    expect(outcome.result).toBeNull();
    expect(Date.now() - started).toBeGreaterThanOrEqual(900);
    const worker = FakeWorker.instances[0];
    expect(worker.terminated).toBe(true);
  });

  it("starts a fresh worker for the next run after a kill", async () => {
    const { runInSandbox } = await import("@/lib/sandbox/client");
    await runInSandbox("duckdb", "SELECT 1", [], [], { timeoutMs: 1_000 });
    FakeWorker.mode = "respond";
    const outcome = await runInSandbox("duckdb", "SELECT 1", [], [], { timeoutMs: 1_000 });
    expect(outcome.result?.ok).toBe(true);
    expect(FakeWorker.instances).toHaveLength(2);
    expect(FakeWorker.instances[0].terminated).toBe(true);
    expect(FakeWorker.instances[1].terminated).toBe(false);
  });
});

describe("messages are matched to their request and bounded", () => {
  it("forwards progress and then the result", async () => {
    FakeWorker.mode = "progress";
    const { runInSandbox } = await import("@/lib/sandbox/client");
    const phases: string[] = [];
    const pending = runInSandbox("duckdb", "SELECT 1", [], [], {
      timeoutMs: 1_000,
      onProgress: (p) => {
        phases.push(p.phase);
        const request = FakeWorker.instances[0].posted[0] as { requestId: string };
        // A well-behaved worker posts the result next; the fake needs a nudge
        // because the client does not poll.
        FakeWorker.instances[0].emit("message", {
          data: {
            kind: "result",
            requestId: request.requestId,
            ok: false,
            engine: "duckdb-wasm",
            error: "x",
            assertions: [],
            durationMs: 0,
          },
        });
      },
    });
    const outcome = await pending;
    expect(phases).toEqual(["running"]);
    expect(outcome.result).not.toBeNull();
  });

  it("ignores a response addressed to a different request", async () => {
    const { runInSandbox } = await import("@/lib/sandbox/client");
    const pending = runInSandbox("duckdb", "SELECT 1", [], [], { timeoutMs: 1_000 });
    FakeWorker.instances[0].emit("message", {
      data: { kind: "result", requestId: "someone-else", ok: true, columns: [], rows: [], rowCount: 0, columnCount: 0, durationMs: 1, assertions: [] },
    });
    const outcome = await pending;
    // The stale message did not settle it; the timeout did.
    expect(outcome.timedOut).toBe(true);
    expect(outcome.result).toBeNull();
  });

  it("treats a worker that cannot start as unavailable, not as a failure", async () => {
    FakeWorker.mode = "error";
    const { runInSandbox } = await import("@/lib/sandbox/client");
    const outcome = await runInSandbox("pyodide", "print(1)", [], [], { timeoutMs: 1_000 });
    expect(outcome.unavailable).toBe(true);
    expect(outcome.result).toBeNull();
    expect(FakeWorker.instances[0].terminated).toBe(true);
  });
});

describe("the environment probe decides before a worker exists", () => {
  it("refuses to start when WebAssembly is missing", async () => {
    (globalThis as { WebAssembly?: unknown }).WebAssembly = undefined;
    const { sandboxCapability, runInSandbox, disposeSandboxWorkers } = await import("@/lib/sandbox/client");
    disposeSandboxWorkers();
    expect(sandboxCapability()).toMatchObject({ supported: false, reason: "no-wasm" });
    const outcome = await runInSandbox("duckdb", "SELECT 1", [], []);
    expect(outcome.unavailable).toBe(true);
    expect(FakeWorker.instances).toHaveLength(0);
  });

  it("refuses on the server, where there is no window", async () => {
    (globalThis as { window?: unknown }).window = undefined;
    const { sandboxCapability } = await import("@/lib/sandbox/client");
    expect(sandboxCapability()).toMatchObject({ supported: false, reason: "ssr" });
  });
});

describe("a worker that throws on construction degrades instead of crashing", () => {
  it("reports unavailable with the reason", async () => {
    (globalThis as { Worker?: unknown }).Worker = class {
      constructor() {
        throw new Error("blocked by CSP");
      }
    };
    const { runInSandbox, disposeSandboxWorkers } = await import("@/lib/sandbox/client");
    disposeSandboxWorkers();
    const outcome = await runInSandbox("duckdb", "SELECT 1", [], []);
    expect(outcome.unavailable).toBe(true);
    expect(outcome.reason).toContain("CSP");
  });
});

describe("the worker URL table is static", () => {
  it("maps both engines to same-origin assets", async () => {
    const { SANDBOX_WORKER_PATHS } = await import("@/lib/sandbox/client");
    expect(SANDBOX_WORKER_PATHS.duckdb).toBe("/workers/duckdb-worker.js");
    expect(SANDBOX_WORKER_PATHS.pyodide).toBe("/workers/pyodide-worker.js");
  });
});
