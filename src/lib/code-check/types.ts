/**
 * Shared types for the browser-only code validation lane.
 *
 * Nothing here executes arbitrary candidate code on the server. SQL is
 * interpreted by a deliberately small read-only SELECT subset; Python and
 * algorithm answers are checked against structural assertions. Both produce
 * the same `CodeValidation` shape so the Rubric prompt can consume one format.
 */
export interface DataColumn {
  name: string;
  type: string;
  description?: string;
}

export interface DataTable {
  name: string;
  description: string;
  columns: DataColumn[];
  rows: Record<string, string | number | null>[];
  metricNote?: string;
}

export type SqlValue = string | number | null;

export interface QueryResult {
  columns: string[];
  rows: SqlValue[][];
  /**
   * Which engine produced this grid, for the debrief evidence trail.
   *
   * `browser-select-subset` is the original teaching runner; `duckdb-wasm` is
   * the real engine and `pyodide-wasm` is real Python. The union (rather than a
   * new type) keeps every consumer — sanitizer, evidence text, report card —
   * reading one shape.
   */
  engine: "browser-select-subset" | "duckdb-wasm" | "pyodide-wasm";
}

export interface StructuredCheck {
  id: string;
  label: string;
  /** RegExp source, evaluated case-insensitively in the browser. */
  pattern: string;
  hint: string;
}

export interface CodeChallenge {
  language: "sql" | "python";
  prompt: string;
  starter: string;
  /** SQL only: table the query is expected to read. */
  table?: string;
  /** SQL only: deterministic expected result for the sample rows. */
  expected?: QueryResult;
  /** Both languages: structural assertions that must all pass. */
  checks: StructuredCheck[];
}

export interface CheckOutcome {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface CodeValidation {
  mode: "sql" | "structured";
  ok: boolean;
  checks: CheckOutcome[];
  result?: QueryResult;
  error?: string;
}

/**
 * The last local validation, bound to the exact buffer it validated.
 *
 * Storing the code alongside the outcome lets settlement decide whether the
 * evidence still describes the final submission: a candidate who edits after
 * the last run gets a fresh validation rather than a stale green check.
 */
export interface StoredCodeValidation {
  version: 1;
  code: string;
  validation: CodeValidation;
  validatedAt: number;
}
