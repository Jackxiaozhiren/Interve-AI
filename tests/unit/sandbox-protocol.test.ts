/**
 * The sandbox contract: what a worker may hand back, and what the app accepts.
 *
 * These tests exist because the dangerous half of "run candidate code in the
 * browser" is not the running — it is what comes back. A 50k-row grid, an
 * unbounded engine error, a stale response from the previous run: each of those
 * would reach React state or the Rubric envelope if `sanitizeSandboxResponse`
 * only forwarded the message.
 */
import { describe, expect, it } from "vitest";
import {
  SANDBOX_LIMITS,
  isSandboxRunRequest,
  sandboxGrid,
  sanitizeSandboxResponse,
} from "@/lib/sandbox/protocol";
import { cellsEqual, compareExpectedResult } from "@/lib/sandbox/compare";

const success = (overrides: Record<string, unknown> = {}) => ({
  kind: "result",
  requestId: "r1",
  ok: true,
  engine: "duckdb-wasm",
  columns: ["a", "b"],
  rows: [1, "x", 2, "y"],
  rowCount: 2,
  columnCount: 2,
  durationMs: 12,
  assertions: [],
  ...overrides,
});

describe("the request shape is checked, not trusted", () => {
  it("accepts a well-formed run request", () => {
    expect(
      isSandboxRunRequest({ kind: "run", requestId: "a", engine: "duckdb", code: "select 1", tables: [], checks: [] })
    ).toBe(true);
  });

  it("rejects an unknown engine or a missing code buffer", () => {
    expect(isSandboxRunRequest({ kind: "run", requestId: "a", engine: "node", code: "x", tables: [], checks: [] })).toBe(false);
    expect(isSandboxRunRequest({ kind: "run", requestId: "a", engine: "duckdb", tables: [], checks: [] })).toBe(false);
  });
});

describe("worker responses are bounded before they reach the app", () => {
  it("rebuilds a success payload and clips the grid to its declared size", () => {
    const out = sanitizeSandboxResponse(success({ rows: new Array(100).fill(1), rowCount: 2, columnCount: 2 }));
    expect(out).not.toBeNull();
    if (out?.kind !== "result" || !out.ok) throw new Error("expected a success");
    expect(out.rows).toHaveLength(4);
    expect(sandboxGrid(out)).toEqual([[1, 1], [1, 1]]);
  });

  it("rejects a row count above the cap instead of rendering it", () => {
    const out = sanitizeSandboxResponse(
      success({ rowCount: SANDBOX_LIMITS.maxRows + 1000, rows: new Array(10).fill(1), columnCount: 2 })
    );
    if (out?.kind !== "result" || !out.ok) throw new Error("expected a success");
    expect(out.rowCount).toBe(SANDBOX_LIMITS.maxRows);
  });

  it("keeps only finite numbers and clips long strings", () => {
    const out = sanitizeSandboxResponse(
      success({ rows: [Number.NaN, Number.POSITIVE_INFINITY, "y".repeat(20_000), { nested: true }] })
    );
    if (out?.kind !== "result" || !out.ok) throw new Error("expected a success");
    expect(out.rows[0]).toBeNull();
    expect(out.rows[1]).toBeNull();
    expect(String(out.rows[2]).length).toBeLessThanOrEqual(SANDBOX_LIMITS.maxTextChars);
    expect(out.rows[3]).toBeNull();
  });

  it("clips the error text and preserves the unavailability flag", () => {
    const out = sanitizeSandboxResponse({
      kind: "result",
      requestId: "r1",
      ok: false,
      engine: "pyodide-wasm",
      error: "boom".repeat(1000),
      unavailable: true,
      assertions: [],
      durationMs: 3,
    });
    if (out?.kind !== "result" || out.ok) throw new Error("expected a failure");
    expect(out.error.length).toBeLessThanOrEqual(SANDBOX_LIMITS.maxErrorChars);
    expect(out.unavailable).toBe(true);
    expect(out.engine).toBe("pyodide-wasm");
  });

  it("drops assertions with a broken shape rather than rendering them", () => {
    const out = sanitizeSandboxResponse(
      success({ assertions: [{ id: "a", label: "ok", passed: true, detail: "" }, "nope", { id: 1 }] })
    );
    if (out?.kind !== "result" || !out.ok) throw new Error("expected a success");
    expect(out.assertions).toHaveLength(1);
    expect(out.assertions[0].passed).toBe(true);
  });

  it("rejects anything that is not a protocol message", () => {
    expect(sanitizeSandboxResponse(null)).toBeNull();
    expect(sanitizeSandboxResponse({ kind: "result" })).toBeNull();
    expect(sanitizeSandboxResponse({ kind: "progress", requestId: "r1", phase: "running", message: "x" })).toMatchObject({
      kind: "progress",
      phase: "running",
    });
  });
});

describe("expected-output comparison is type- and numeric-tolerant", () => {
  it("treats a rounded expected value as equal to the engine's double", () => {
    expect(cellsEqual("0.0913", 0.09128205128205128)).toBe(true);
    expect(cellsEqual(0.0304, "0.03037037037037037")).toBe(true);
    expect(cellsEqual("brand", "brand")).toBe(true);
  });

  it("still fails a materially different number or string", () => {
    expect(cellsEqual("0.0913", 0.0913 * 1.2)).toBe(false);
    expect(cellsEqual("brand", "non-brand")).toBe(false);
    expect(cellsEqual(null, 0)).toBe(false);
  });

  it("reports a row-count mismatch before comparing cells", () => {
    const out = sanitizeSandboxResponse(success({ rowCount: 1, rows: [1, "x"] }));
    if (out?.kind !== "result" || !out.ok) throw new Error("expected a success");
    const comparison = compareExpectedResult(
      { columns: ["a", "b"], rows: [[1, "x"], [2, "y"]], engine: "browser-select-subset" },
      out
    );
    expect(comparison.passed).toBe(false);
    expect(comparison.note).toContain("行数不一致");
  });

  it("passes a matching grid and explains a single-cell miss", () => {
    const out = sanitizeSandboxResponse(success());
    if (out?.kind !== "result" || !out.ok) throw new Error("expected a success");
    expect(
      compareExpectedResult({ columns: ["a", "b"], rows: [[1, "x"], [2, "y"]], engine: "browser-select-subset" }, out).passed
    ).toBe(true);
    const miss = compareExpectedResult(
      { columns: ["a", "b"], rows: [[1, "x"], [2, "z"]], engine: "browser-select-subset" },
      out
    );
    expect(miss.passed).toBe(false);
    expect(miss.mismatches[0]).toMatchObject({ row: 1, column: 1, expected: "z", actual: "y" });
  });
});
