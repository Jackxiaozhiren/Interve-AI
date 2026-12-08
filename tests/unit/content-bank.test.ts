import { describe, expect, it } from "vitest";
import { CASES, caseBySlug, casesForDomain, casesForTrack, domainOf, primaryCaseForTrack } from "@/lib/case-bank";
import { trapForCase } from "@/lib/agentic/traps";
import { DimensionSchema } from "@/ai/evaluation-contract";
import { RUBRICS } from "@/ai/rubrics";
import { buildEvaluationUserPrompt } from "@/ai/prompts/evaluation";
import { INTERVIEW_TRACKS } from "@/ai/interview/types";

describe("the open case bank", () => {
  it("keeps the original thirteen cases per vertical track inside tech-data", () => {
    // The original 52 are the asset this rewrite must not damage. The rule is
    // scoped to the tech-data bucket so a new domain can grow independently.
    const original = CASES.filter((c) => domainOf(c) === "tech-data");
    expect(original).toHaveLength(52);
    for (const track of INTERVIEW_TRACKS) {
      expect(casesForTrack(track.id).filter((c) => domainOf(c) === "tech-data"), track.id).toHaveLength(13);
      expect(primaryCaseForTrack(track.id).rubricId).toBe(track.id);
    }
  });

  it("ships three cross-domain scenarios per new scenario pack", () => {
    expect(CASES).toHaveLength(61);
    for (const domain of ["quant-finance", "business-strategy", "research-defense"] as const) {
      expect(casesForDomain(domain), domain).toHaveLength(3);
      for (const item of casesForDomain(domain)) {
        expect(item.packId, item.id).toBe(domain);
        expect(item.rubricId, item.id).toBe(domain);
        expect(item.tables?.length, item.id).toBeGreaterThan(0);
      }
    }
  });

  it("gives every scenario-pack case a curated copilot trap", () => {
    for (const item of CASES.filter((c) => domainOf(c) !== "tech-data")) {
      const trap = trapForCase(item.id);
      expect(trap?.trapId, item.id).toBe(item.copilotTrap?.trapId);
      expect(trap?.fixSignals.length, item.id).toBeGreaterThan(0);
    }
  });

  it("keeps unique slugs and SEO-safe public previews", () => {
    expect(new Set(CASES.map((c) => c.slug)).size).toBe(61);
    for (const c of CASES) {
      expect(caseBySlug(c.slug)?.id, c.slug).toBe(c.id);
      expect(c.seo.description.length, c.id).toBeGreaterThanOrEqual(100);
      expect(c.seo.pitfalls, c.id).toHaveLength(3);
      expect(c.seo.dimensions.length, c.id).toBeGreaterThanOrEqual(3);
      expect(c.staffAnswer.rewrite.length, c.id).toBeGreaterThan(100);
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
