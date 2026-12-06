/** Browser-only validation entry point. No `eval`, no network, no server code. */
import { runLocalSql, sameQueryResult } from "./sql-runner";
import type {
  CodeChallenge,
  CodeValidation,
  DataTable,
  StoredCodeValidation,
  StructuredCheck,
} from "./types";

export type { CodeValidation, StoredCodeValidation } from "./types";

function runChecks(code: string, checks: StructuredCheck[]) {
  return checks.map((check) => {
    let passed = false;
    try {
      passed = new RegExp(check.pattern, "i").test(code);
    } catch {
      passed = false;
    }
    return {
      id: check.id,
      label: check.label,
      passed,
      detail: passed ? "已命中" : check.hint,
    };
  });
}

export function validateCode(
  code: string,
  challenge: CodeChallenge | undefined,
  tables: DataTable[] = []
): CodeValidation {
  if (!challenge) {
    return { mode: "structured", ok: code.trim().length > 0, checks: [] };
  }
  const checks = runChecks(code, challenge.checks ?? []);
  if (challenge.language === "sql") {
    try {
      const result = runLocalSql(code, tables);
      const expectedOk = sameQueryResult(challenge.expected, result);
      if (!expectedOk) {
        checks.push({
          id: "expected-result",
          label: "结果与样本表口径一致",
          passed: false,
          detail: "查询已执行，但返回结果与基准口径不同；检查统计粒度和去重方式。",
        });
      }
      return {
        mode: "sql",
        ok: checks.every((c) => c.passed),
        checks,
        result,
      };
    } catch (error) {
      return {
        mode: "sql",
        ok: false,
        checks,
        error: error instanceof Error ? error.message : "查询无法执行",
      };
    }
  }
  return {
    mode: "structured",
    ok: code.trim().length > 0 && checks.every((c) => c.passed),
    checks,
  };
}

/** Compact, bounded text for the Rubric evidence envelope. */
export function codeEvidenceText(code: string, validation: CodeValidation, maxChars = 4000): string {
  const lines = [
    "Final code (untrusted candidate artifact):",
    code.slice(0, maxChars),
    `Local validation: ${validation.ok ? "passed" : "not passed"}`,
    ...validation.checks.map((c) => `- ${c.label}: ${c.passed ? "pass" : `fail (${c.detail})`}`),
  ];
  if (validation.result) {
    lines.push(
      `Runner: ${validation.result.engine}`,
      `Result columns: ${validation.result.columns.join(", ")}`,
      `Result rows (first 8): ${JSON.stringify(validation.result.rows.slice(0, 8))}`
    );
  }
  if (validation.error) lines.push(`Runner error: ${validation.error}`);
  return lines.join("\n").slice(0, maxChars);
}

const MAX_STORED_CODE_CHARS = 8000;
const MAX_STORED_CHECKS = 20;
const MAX_STORED_FIELD_CHARS = 200;

function boundedText(value: unknown): string {
  return typeof value === "string" ? value.slice(0, MAX_STORED_FIELD_CHARS) : "";
}

/**
 * localStorage is untrusted input. A hostile or merely corrupt payload must
 * never reach the Rubric envelope with an unbounded detail/error string, so
 * every field is typed, capped and rebuilt here before it is used.
 */
export function sanitizeStoredCodeValidation(raw: unknown): StoredCodeValidation | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  if (record.version !== 1 || typeof record.code !== "string") return null;
  if (!record.validation || typeof record.validation !== "object") return null;

  const candidate = record.validation as Record<string, unknown>;
  if (candidate.mode !== "sql" && candidate.mode !== "structured") return null;
  if (typeof candidate.ok !== "boolean" || !Array.isArray(candidate.checks)) return null;

  const checks = candidate.checks.slice(0, MAX_STORED_CHECKS).flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const check = entry as Record<string, unknown>;
    return [{
      id: boundedText(check.id),
      label: boundedText(check.label),
      passed: check.passed === true,
      detail: boundedText(check.detail),
    }];
  });

  const validation: CodeValidation = {
    mode: candidate.mode,
    ok: candidate.ok,
    checks,
  };

  if (candidate.result && typeof candidate.result === "object") {
    const result = candidate.result as Record<string, unknown>;
    const engine =
      result.engine === "duckdb-wasm" || result.engine === "pyodide-wasm"
        ? result.engine
        : "browser-select-subset";
    const columns = Array.isArray(result.columns)
      ? result.columns.slice(0, 20).map((value) => boundedText(value).slice(0, 100))
      : [];
    const rows = Array.isArray(result.rows)
      ? result.rows.slice(0, 8).map((row) =>
          Array.isArray(row)
            ? row.slice(0, 20).map((value) =>
                typeof value === "string"
                  ? value.slice(0, MAX_STORED_FIELD_CHARS)
                  : typeof value === "number" && Number.isFinite(value)
                    ? value
                    : null
              )
            : []
        )
      : [];
    validation.result = { columns, rows, engine };
  }
  if (typeof candidate.error === "string") {
    validation.error = candidate.error.slice(0, 500);
  }

  return {
    version: 1,
    code: record.code.slice(0, MAX_STORED_CODE_CHARS),
    validation,
    validatedAt:
      typeof record.validatedAt === "number" && Number.isFinite(record.validatedAt)
        ? record.validatedAt
        : 0,
  };
}

export interface CodeValidationEnvelope {
  /** Bounded text sent to the Rubric as evidence. */
  text: string;
  /** Same evidence in structured form, for the report card. */
  validation: CodeValidation;
}

/**
 * One evidence source for the demo and the signed-in room. A stored result is
 * reused only when it describes the exact final buffer; otherwise the same
 * browser-only validator runs again so a green check can never be attached to
 * code the candidate changed afterwards.
 */
export function buildCodeValidationEnvelope(
  code: string,
  challenge: CodeChallenge | undefined,
  tables: DataTable[] = [],
  stored: StoredCodeValidation | null = null,
  maxChars = 4000
): CodeValidationEnvelope | undefined {
  if (!challenge) return undefined;
  const bound = Math.max(200, Math.min(4000, Math.floor(maxChars)));
  const validation =
    stored && stored.code === code ? stored.validation : validateCode(code, challenge, tables);
  return { text: codeEvidenceText(code, validation, bound), validation };
}
