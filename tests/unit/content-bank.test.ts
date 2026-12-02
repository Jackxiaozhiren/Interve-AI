import { describe, expect, it } from "vitest";
import { CASES, casesForTrack, primaryCaseForTrack } from "@/lib/case-bank";
import { DimensionSchema } from "@/ai/evaluation-contract";
import { RUBRICS } from "@/ai/rubrics";
import { buildEvaluationUserPrompt } from "@/ai/prompts/evaluation";
import { INTERVIEW_TRACKS } from "@/ai/interview/types";

describe("the open case bank", () => {
  it("ships two benchmark cases per vertical track", () => {
    expect(CASES).toHaveLength(8);
    for (const track of INTERVIEW_TRACKS) {
      expect(casesForTrack(track.id), track.id).toHaveLength(2);
      expect(primaryCaseForTrack(track.id).rubricId).toBe(track.id);
    }
  });

  it("links ML/SWE cases to both Monaco and tldraw", () => {
    for (const c of CASES.filter((x) => x.track === "ml-ai-systems" || x.track === "swe-grad")) {
      expect(c.tools.monaco, `${c.id} monaco`).toBe(true);
      expect(c.tools.tldraw, `${c.id} tldraw`).toBe(true);
    }
  });

  it("carries a dirty-data trap and a bilingual debrief", () => {
    for (const c of CASES) {
      expect(c.context.trap.length).toBeGreaterThan(20);
      expect(c.bilingual.en.length).toBeGreaterThan(20);
      expect(c.bilingual.zh.length).toBeGreaterThan(20);
    }
  });
});

describe("calibrated dimension contract", () => {
  const base = {
    id: "metric_reasoning",
    score: 3,
    evidence: ["quote"],
    rationale: "because of the quote",
    confidence: "medium" as const,
    improvement: "name the cohort",
  };

  it("accepts explicit provenance and abstention fields", () => {
    const parsed = DimensionSchema.parse({
      ...base,
      evidence_quotes: ["quote"],
      confidence_level: "medium",
      abstention_flag: "insufficient_evidence",
    });
    expect(parsed.abstention_flag).toBe("insufficient_evidence");
  });

  it("keeps historical V2 dimensions valid", () => {
    expect(DimensionSchema.parse(base).evidence_quotes).toBeUndefined();
  });

  it("asks the evaluator for the calibrated field names", () => {
    const prompt = buildEvaluationUserPrompt([], undefined, RUBRICS["general-v1"], "bilingual");
    expect(prompt).toContain("evidence_quotes");
    expect(prompt).toContain("abstention_flag");
    expect(prompt).toMatch(/Simplified Chinese/);
  });
});
