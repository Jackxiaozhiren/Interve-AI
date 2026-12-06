/**
 * Expected-output comparison for real engine results.
 *
 * The case bank's `expected` blocks were authored for the old rounded subset
 * runner: `0.0913` there, `0.09128205128205128` from DuckDB here. Byte equality
 * would therefore fail every *correct* answer, which is worse than no check at
 * all — a candidate would learn to distrust the green badge.
 *
 * So the comparison is type-tolerant and numeric-tolerant, and it says so:
 * values are matched positionally (aliases are the candidate's business), numbers
 * within 1e-4 absolute/relative, text exactly after trimming. Mismatches are
 * reported with row/column so the debrief can point at the grain that broke.
 */
import type { QueryResult, SqlValue } from "@/lib/code-check/types";
import type { SandboxSuccess } from "./protocol";
import { sandboxGrid } from "./protocol";

export interface ResultMismatch {
  row: number;
  column: number;
  expected: SqlValue;
  actual: SqlValue;
}

export interface ResultComparison {
  passed: boolean;
  /** Human-readable, bounded explanation for the check line. */
  note: string;
  mismatches: ResultMismatch[];
}

const NUMERIC = /^-?\d+(\.\d+)?([eE][+-]?\d+)?$/;

function asNumber(value: SqlValue): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && NUMERIC.test(value.trim())) return Number(value.trim());
  return null;
}

export function cellsEqual(expected: SqlValue, actual: SqlValue): boolean {
  if (expected === null || actual === null) return expected === actual;
  const a = asNumber(expected);
  const b = asNumber(actual);
  if (a !== null && b !== null) {
    const diff = Math.abs(a - b);
    return diff <= 1e-4 || diff <= 1e-4 * Math.max(Math.abs(a), Math.abs(b));
  }
  return String(expected).trim() === String(actual).trim();
}

export function compareExpectedResult(
  expected: QueryResult | undefined,
  result: SandboxSuccess
): ResultComparison {
  if (!expected) {
    return { passed: result.rowCount > 0, note: "无基准输出，仅校验查询可执行且返回行。", mismatches: [] };
  }
  const actual = sandboxGrid(result);
  const mismatches: ResultMismatch[] = [];

  if (actual.length !== expected.rows.length) {
    return {
      passed: false,
      note: `行数不一致：基准 ${expected.rows.length} 行，实际 ${actual.length} 行。`,
      mismatches: [],
    };
  }
  if (result.columnCount !== expected.columns.length) {
    return {
      passed: false,
      note: `列数不一致：基准 ${expected.columns.length} 列（${expected.columns.join(", ")}），实际 ${result.columnCount} 列。`,
      mismatches: [],
    };
  }

  for (let r = 0; r < expected.rows.length; r++) {
    for (let c = 0; c < expected.columns.length; c++) {
      const want = expected.rows[r]?.[c] ?? null;
      const got = actual[r]?.[c] ?? null;
      if (!cellsEqual(want, got)) {
        mismatches.push({ row: r, column: c, expected: want, actual: got });
      }
    }
  }

  if (mismatches.length === 0) {
    return { passed: true, note: `结果与基准口径一致（${expected.rows.length} 行 × ${expected.columns.length} 列）。`, mismatches };
  }
  const first = mismatches[0];
  return {
    passed: false,
    note: `有 ${mismatches.length} 个单元格与基准不一致，首个在第 ${first.row + 1} 行「${expected.columns[first.column]}」：期望 ${String(first.expected)}，实际 ${String(first.actual)}。`,
    mismatches: mismatches.slice(0, 5),
  };
}
