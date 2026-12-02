import { describe, expect, it } from "vitest";
import { EvaluationV2Schema } from "@/ai/evaluation-contract";
import { CASES } from "@/lib/case-bank";
import { buildDemoEvaluation } from "@/lib/demo-eval";

const caseItem = CASES.find((c) => c.id === "ds-funnel-drop")!;

function input(answer: string, ok = true) {
  return {
    trackId: "ds-strategy" as const,
    caseItem,
    question: caseItem.questions[0].prompt,
    answer,
    code: "SELECT platform FROM sessions;",
    validation: { mode: "sql" as const, ok, checks: [] },
    whiteboardSummary: "",
  };
}

describe("zero-LLM demo evaluation", () => {
  it("produces a schema-valid V2 object with staff rewrite", () => {
    const result = EvaluationV2Schema.safeParse(buildDemoEvaluation(input("I counted distinct sessions by platform and got 3 purchases per platform.")));
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.staff_level_rewrite?.length).toBe(2);
      expect(result.data.next_killer_followups?.length).toBeGreaterThan(0);
    }
  });

  it("abstains on thin answers instead of inventing a quote", () => {
    const evaluation = buildDemoEvaluation(input("maybe"));
    expect(evaluation.readiness).toBe("needs_foundation");
    expect(evaluation.dimensions.every((d) => d.abstention_flag === "insufficient_evidence")).toBe(true);
  });

  it("is deterministic", () => {
    expect(buildDemoEvaluation(input("a concrete answer with a number 12"))).toEqual(
      buildDemoEvaluation(input("a concrete answer with a number 12"))
    );
  });
});
