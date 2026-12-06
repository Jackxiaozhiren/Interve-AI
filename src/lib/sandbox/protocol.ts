/**
 * Wire protocol between the app thread and the two execution workers.
 *
 * Deliberately boring and fully serialisable: every message is a plain object
 * with a `kind` discriminator and a `requestId`, so a malformed or hostile
 * message from either side can be rejected by shape instead of being trusted.
 * The workers live in `public/workers/` as static files (see the note there) —
 * this module is the contract both sides are tested against, and it is the only
 * thing the UI is allowed to depend on.
 *
 * Nothing here executes code on the server. The candidate's SQL/Python never
 * leaves the tab: the worker is a browser sandbox, and the only thing that goes
 * back to the API is a bounded text summary the candidate has seen.
 */
import type { DataTable, StructuredCheck } from "@/lib/code-check/types";

export type SandboxEngine = "duckdb" | "pyodide";

/** Result kind the UI renders. Mirrors `QueryResult.engine` for tables. */
export type SandboxEngineId = "duckdb-wasm" | "pyodide-wasm";

export interface SandboxRunRequest {
  kind: "run";
  requestId: string;
  engine: SandboxEngine;
  /** The candidate's buffer, verbatim. Never pre-processed on this side. */
  code: string;
  /** Sample tables the case ships; created as real in-memory tables. */
  tables: DataTable[];
  /** Structural regex assertions, evaluated in the worker for one round trip. */
  checks: StructuredCheck[];
}

export interface SandboxProgress {
  kind: "progress";
  requestId: string;
  /** Coarse, user-facing stages so the UI can show a real loading bar. */
  phase: "loading-engine" | "loading-packages" | "building-tables" | "running";
  message: string;
}

export interface SandboxAssertion {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface SandboxSuccess {
  kind: "result";
  requestId: string;
  ok: true;
  engine: SandboxEngineId;
  /** Column labels, in the order the engine returned them. */
  columns: string[];
  rows: (string | number | null)[];
  /**
   * Column-major values are flattened row-major: `rows` is an array of cells,
   * and `rowCount`/`columnCount` describe the grid. A flat array keeps the
   * structured-clone cost of a wide result low and avoids a nested array per row.
   */
  rowCount: number;
  columnCount: number;
  /** Wall-clock execution time inside the worker, excluding engine load. */
  durationMs: number;
  /** Captured stdout/stderr (Python) or engine notices (DuckDB). */
  stdout?: string;
  stderr?: string;
  /** Structural checks, already evaluated in the worker. */
  assertions: SandboxAssertion[];
  /** True when the query was refused before execution (e.g. write statement). */
  refused?: boolean;
}

export interface SandboxFailure {
  kind: "result";
  requestId: string;
  ok: false;
  engine: SandboxEngineId;
  /** Candidate-facing message. Engine internals stay in `detail`. */
  error: string;
  /** Truncated raw error for the debrief trail, never rendered raw in the UI. */
  detail?: string;
  /** True when the engine could not be loaded at all (offline / CSP / no Wasm). */
  unavailable?: boolean;
  assertions: SandboxAssertion[];
  durationMs: number;
}

export type SandboxResult = SandboxSuccess | SandboxFailure;

export type SandboxResponse = SandboxProgress | SandboxResult;

/** Message the loader answers with when it cannot even start the engine. */
export interface SandboxUnavailable {
  kind: "unavailable";
  requestId: string;
  engine: SandboxEngineId;
  reason: string;
}

export const SANDBOX_TIMEOUT_MS = 5_000;

/** Bound every string that can come back from a worker into the app. */
export const SANDBOX_LIMITS = {
  maxRows: 500,
  maxColumns: 40,
  maxTextChars: 8_000,
  maxErrorChars: 600,
} as const;

export function isSandboxRunRequest(value: unknown): value is SandboxRunRequest {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    v.kind === "run" &&
    typeof v.requestId === "string" &&
    (v.engine === "duckdb" || v.engine === "pyodide") &&
    typeof v.code === "string" &&
    Array.isArray(v.tables) &&
    Array.isArray(v.checks)
  );
}

/**
 * Rebuild a worker response into the app's bounded domain object.
 *
 * localStorage, postMessage and a future engine swap are all untrusted input:
 * a response with a 10k-row grid or an unbounded error string must be clipped
 * before it reaches React state / the Rubric envelope, not after.
 */
export function sanitizeSandboxResponse(raw: unknown): SandboxResponse | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;
  if (typeof v.requestId !== "string") return null;

  if (v.kind === "progress") {
    const phases = ["loading-engine", "loading-packages", "building-tables", "running"] as const;
    const phase = phases.find((p) => p === v.phase) ?? "running";
    return {
      kind: "progress",
      requestId: v.requestId,
      phase,
      message: typeof v.message === "string" ? v.message.slice(0, 200) : "",
    };
  }
  if (v.kind !== "result") return null;

  const engine: SandboxEngineId = v.engine === "pyodide-wasm" ? "pyodide-wasm" : "duckdb-wasm";
  const assertions = Array.isArray(v.assertions)
    ? v.assertions.slice(0, 20).flatMap((entry) => {
        if (!entry || typeof entry !== "object") return [];
        const a = entry as Record<string, unknown>;
        // A nameless assertion cannot be rendered or cited, so it is not kept:
        // forwarding it would put an empty bullet in the debrief.
        if (typeof a.id !== "string" || !a.id) return [];
        return [{
          id: a.id.slice(0, 64),
          label: typeof a.label === "string" ? a.label.slice(0, 200) : "",
          passed: a.passed === true,
          detail: typeof a.detail === "string" ? a.detail.slice(0, 300) : "",
        }];
      })
    : [];

  if (v.ok === true) {
    const columns = Array.isArray(v.columns)
      ? v.columns.slice(0, SANDBOX_LIMITS.maxColumns).map((c) => String(c).slice(0, 120))
      : [];
    const cells = Array.isArray(v.rows) ? v.rows : [];
    const rowCount = Math.max(0, Math.min(SANDBOX_LIMITS.maxRows, Number(v.rowCount) || 0));
    const columnCount = columns.length;
    const bounded = cells
      .slice(0, rowCount * columnCount)
      .map((cell) => {
        if (typeof cell === "number") return Number.isFinite(cell) ? cell : null;
        if (typeof cell === "string") return cell.slice(0, SANDBOX_LIMITS.maxTextChars);
        return null;
      });
    return {
      kind: "result",
      requestId: v.requestId,
      ok: true,
      engine,
      columns,
      rows: bounded,
      rowCount,
      columnCount,
      durationMs: Math.max(0, Math.round(Number(v.durationMs) || 0)),
      stdout: typeof v.stdout === "string" ? v.stdout.slice(0, SANDBOX_LIMITS.maxTextChars) : undefined,
      stderr: typeof v.stderr === "string" ? v.stderr.slice(0, SANDBOX_LIMITS.maxTextChars) : undefined,
      assertions,
      refused: v.refused === true,
    };
  }

  return {
    kind: "result",
    requestId: v.requestId,
    ok: false,
    engine,
    error: typeof v.error === "string" ? v.error.slice(0, SANDBOX_LIMITS.maxErrorChars) : "执行失败",
    detail: typeof v.detail === "string" ? v.detail.slice(0, SANDBOX_LIMITS.maxTextChars) : undefined,
    unavailable: v.unavailable === true,
    assertions,
    durationMs: Math.max(0, Math.round(Number(v.durationMs) || 0)),
  };
}

/** Grid view of a success payload (row-major). */
export function sandboxGrid(result: SandboxSuccess): (string | number | null)[][] {
  const out: (string | number | null)[][] = [];
  for (let r = 0; r < result.rowCount; r++) {
    out.push(result.rows.slice(r * result.columnCount, (r + 1) * result.columnCount));
  }
  return out;
}
