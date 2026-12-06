/**
 * The one entry point the UI uses to validate a candidate's buffer.
 *
 * It returns the *existing* `CodeValidation` shape on purpose: the Rubric
 * envelope, the settlement hook, the report card and the stored-validation
 * sanitizer all keep working unchanged, and a real DuckDB run simply arrives
 * with `result.engine === "duckdb-wasm"` and truthful timings.
 *
 * Fallback ladder (each step degrades, never blocks):
 *   real engine → (unavailable / worker dead) → structured validator
 *   real engine → (query error / timeout) → reported as a failure, not a fallback
 * because a timeout or a SQL error is *information about the answer*, while a
 * missing WebAssembly is information about the browser.
 */
import { validateCode } from "@/lib/code-check/validator";
import type { CodeChallenge, CodeValidation, DataTable, QueryResult } from "@/lib/code-check/types";
import { runInSandbox, type SandboxOutcome } from "./client";
import { compareExpectedResult } from "./compare";
import {
  sandboxGrid,
  type SandboxAssertion,
  type SandboxEngine,
  type SandboxProgress,
  type SandboxResult,
  type SandboxSuccess,
} from "./protocol";

export type ExecutionEngine = QueryResult["engine"];

export interface ChallengeRun {
  validation: CodeValidation;
  /** Which engine actually produced the result. */
  engine: ExecutionEngine;
  /** True when the browser ran the code for real (vs. the structured fallback). */
  realExecution: boolean;
  durationMs?: number;
  timedOut: boolean;
  unavailable: boolean;
  stdout?: string;
  stderr?: string;
  /** Bounded raw error for the debrief, never rendered in the live UI. */
  detail?: string;
}

export interface RunChallengeOptions {
  onProgress?: (progress: SandboxProgress) => void;
  timeoutMs?: number;
}

function engineFor(challenge: CodeChallenge): SandboxEngine | null {
  if (challenge.language === "sql") return "duckdb";
  if (challenge.language === "python") return "pyodide";
  return null;
}

/**
 * A DuckDB grid is positional; a Python run is a terminal. Both collapse onto
 * `QueryResult` (columns × rows) so the report card has one renderer.
 */
function toQueryResult(result: SandboxSuccess): QueryResult {
  const engine: ExecutionEngine = result.engine;
  if (engine === "pyodide-wasm") {
    return {
      columns: ["stdout", "result"],
      rows: [[result.stdout ?? "", result.rows[1] ?? null]],
      engine,
    };
  }
  return { columns: result.columns, rows: sandboxGrid(result), engine };
}

function assertionChecks(assertions: SandboxAssertion[]) {
  return assertions.map((a) => ({ id: a.id, label: a.label, passed: a.passed, detail: a.detail }));
}

function fromSuccess(
  result: SandboxSuccess,
  challenge: CodeChallenge,
  durationMs: number
): ChallengeRun {
  const checks = assertionChecks(result.assertions);

  if (challenge.language === "sql") {
    const comparison = compareExpectedResult(challenge.expected, result);
    checks.push({
      id: "expected-result",
      label: "结果与样本表口径一致",
      passed: comparison.passed,
      detail: comparison.note,
    });
  }

  const validation: CodeValidation = {
    mode: challenge.language === "sql" ? "sql" : "structured",
    ok: checks.every((c) => c.passed),
    checks,
    result: toQueryResult(result),
  };

  if (result.engine === "pyodide-wasm" && result.stderr) {
    validation.error = result.stderr.slice(0, 500);
  }

  return {
    validation,
    engine: result.engine,
    realExecution: true,
    durationMs,
    timedOut: false,
    unavailable: false,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

function fromFailure(
  result: Extract<SandboxResult, { ok: false }>,
  challenge: CodeChallenge
): ChallengeRun {
  const checks = assertionChecks(result.assertions);
  return {
    validation: {
      mode: challenge.language === "sql" ? "sql" : "structured",
      ok: false,
      checks,
      error: result.error,
    },
    engine: result.engine,
    realExecution: result.unavailable !== true,
    timedOut: false,
    unavailable: result.unavailable === true,
    detail: result.detail,
  };
}

function fallback(
  code: string,
  challenge: CodeChallenge | undefined,
  tables: DataTable[],
  extra: Partial<ChallengeRun>
): ChallengeRun {
  const validation = validateCode(code, challenge, tables);
  return {
    validation,
    engine: validation.result?.engine ?? "browser-select-subset",
    realExecution: false,
    timedOut: false,
    unavailable: false,
    ...extra,
  };
}

/**
 * Run `code` against the challenge, preferring the real engine.
 *
 * Kept dependency-injectable (`runInSandbox` is swapped in tests) so the fallback
 * ladder is provable without a browser: every branch here is a unit test, which
 * is the only way "graceful degradation" stays true after the next refactor.
 */
export async function runChallenge(
  code: string,
  challenge: CodeChallenge | undefined,
  tables: DataTable[] = [],
  options: RunChallengeOptions & { sandbox?: typeof runInSandbox } = {}
): Promise<ChallengeRun> {
  if (!challenge) {
    return fallback(code, challenge, tables, {});
  }
  const engine = engineFor(challenge);
  if (!engine) {
    // JavaScript / TypeScript answers have no engine and never did: the
    // structural assertions are the contract for those.
    return fallback(code, challenge, tables, {});
  }

  const run = options.sandbox ?? runInSandbox;
  const outcome: SandboxOutcome = await run(engine, code, tables, challenge.checks ?? [], {
    onProgress: options.onProgress,
    timeoutMs: options.timeoutMs,
  });

  if (outcome.timedOut) {
    return {
      validation: {
        mode: challenge.language === "sql" ? "sql" : "structured",
        ok: false,
        checks: [],
        error: "执行超过 5 秒，已强制终止 Worker（可能是死循环或全表笛卡尔积）。",
      },
      engine: engine === "duckdb" ? "duckdb-wasm" : "pyodide-wasm",
      realExecution: true,
      timedOut: true,
      unavailable: false,
    };
  }

  if (!outcome.result) {
    // Engine never started: the browser, not the answer, is the problem.
    return fallback(code, challenge, tables, {
      unavailable: true,
      detail: outcome.reason,
    });
  }

  const result = outcome.result;
  if (result.ok) return fromSuccess(result, challenge, result.durationMs);

  if (result.unavailable) {
    return fallback(code, challenge, tables, {
      unavailable: true,
      detail: result.detail ?? result.error,
    });
  }
  return fromFailure(result, challenge);
}
