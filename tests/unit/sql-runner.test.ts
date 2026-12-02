import { describe, expect, it } from "vitest";
import { CASES } from "@/lib/case-bank";
import { runLocalSql } from "@/lib/code-check/sql-runner";
import { validateCode } from "@/lib/code-check/validator";

const funnel = CASES.find((c) => c.id === "ds-funnel-drop")!;
const retention = CASES.find((c) => c.id === "ds-metric-move")!;

describe("browser-only SQL validation", () => {
  it("reproduces the declared expected result for the funnel case", () => {
    const result = validateCode(funnel.codeChallenge!.starter, funnel.codeChallenge, funnel.tables);
    expect(result.ok).toBe(true);
    expect(result.result?.rows).toEqual(funnel.codeChallenge!.expected!.rows);
    expect(result.result?.engine).toBe("browser-select-subset");
  });

  it("reproduces the declared expected result for the retention case", () => {
    const result = validateCode(retention.codeChallenge!.starter, retention.codeChallenge, retention.tables);
    expect(result.ok).toBe(true);
    expect(result.result?.rows).toEqual(retention.codeChallenge!.expected!.rows);
  });

  it("punishes the wrong grain instead of silently passing", () => {
    const wrong = "SELECT platform, SUM(checkout_started) AS starts FROM sessions GROUP BY platform";
    const result = validateCode(wrong, funnel.codeChallenge, funnel.tables);
    expect(result.ok).toBe(false);
    expect(result.checks.some((c) => !c.passed)).toBe(true);
  });

  it("rejects writes, joins and unknown columns", () => {
    expect(() => runLocalSql("DELETE FROM sessions", funnel.tables!)).toThrow(/只读/);
    expect(() => runLocalSql("SELECT missing FROM sessions", funnel.tables!)).toThrow(/字段/);
  });

  it("returns a bounded error for multi-statement input", () => {
    const result = validateCode("SELECT 1 FROM sessions; SELECT 2 FROM sessions", funnel.codeChallenge, funnel.tables);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/一条查询/);
  });
});
