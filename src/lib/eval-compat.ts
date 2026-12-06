// Phase 4: legacy ↔ V2 compatibility adapter.
//
// New sessions write `evaluationV2` only. Historical rows carry the Phase 1
// schema (council/hireVerdict/culturalTraits/radarScores). This adapter lets
// every consumer render EITHER shape through one view model, with legacy
// rows explicitly badged — history is preserved, never rewritten.
//
// Phase F1 legacy sunset roadmap (read-only residue, per-file销账):
//   [x] report/[id]/page.tsx — LegacyBanner + · 历史评估 (V2 rows: ReadinessDisclaimer)
//   [x] SessionDetailModal.tsx — same banner pattern
//   [x] PrintableDossier.tsx — bilingual legacy headings (F1)
//   [x] PrintLayout.tsx — bilingual legacy headings (F1)
//   [x] achievements.ts — codes kept for stored unlocks, titles rewritten to readiness language
//   [x] analyze-trends/route.ts — legacy fields as model INPUT only, fallback has no verdicts
//   [x] eval-compat.ts (this file) — single choke point; UI must badge when view.legacy
// Sunset: generation is already gone (Phase 4). Display removal waits for
// (a) privacy retention expiry of pre-V2 rows, then (b) deleting the legacy
// branches file by file with mock-e2e green. No new hire/culture verdicts, ever.
import type { Interview } from "@/lib/db";
import {
  evaluationAverage,
  overallConfidence,
  type EvaluationV2,
} from "@/ai/evaluation-contract";

export interface DimensionView {
  id: string;
  name: string;
  score100: number;
  anchorLevel: number | null;
  evidence: string[];
  rationale: string;
  confidence: "high" | "medium" | "low";
  improvement: string;
  /** Route A calibration: explicit evidence provenance + abstention. */
  evidenceQuotes?: string[];
  confidenceLevel?: "high" | "medium" | "low";
  abstentionFlag?: "insufficient_evidence" | null;
}

export interface EvaluationView {
  kind: "v2" | "legacy" | "none";
  /** True for pre-V2 rows: UI must badge "Legacy assessment". */
  legacy: boolean;
  /** Rubric that produced V2 rows (for drill mapping); null for legacy. */
  rubricId: string | null;
  readinessLabel: string | null;
  readinessRationale: string | null;
  average: number | null;
  confidence: "high" | "medium" | "low" | null;
  dimensions: DimensionView[];
  strengths: string[];
  weaknesses: string[];
  nextDrills: string[];
  /** Staff-level coaching cards for the two weakest dimensions (V2 only). */
  staffRewrites?: NonNullable<EvaluationV2["staff_level_rewrite"]>;
  killerFollowups?: NonNullable<EvaluationV2["next_killer_followups"]>;
  disclaimer: string | null;
}

/**
 * Display names for V2 dimension ids.
 *
 * Only ids whose snake_case form is unreadable in a debrief get an entry; the
 * rest keep rendering the id, which is what every stored row already shows.
 */
const DIMENSION_LABELS: Record<string, string> = {
  ai_collaboration_and_audit: "AI Collaboration & Audit",
};

const LEGACY_DIMENSION_NAMES: Record<string, string> = {
  logic: "Logic",
  expression: "Expression",
  professionalism: "Professionalism",
  confidence: "Confidence (legacy)",
  pressure: "Pressure Handling (legacy)",
  bodyLanguage: "Body Language (legacy)",
  systemDesign: "System Design",
};

function legacyDimensions(interview: Interview): DimensionView[] {
  const r = interview.radarScores;
  if (!r) return [];
  const entries: [string, number | undefined][] = [
    ["logic", r.logic],
    ["expression", r.expression],
    ["professionalism", r.professionalism],
    ["confidence", r.confidence],
    ["pressure", r.pressure],
    ["bodyLanguage", r.bodyLanguage],
    ["systemDesign", r.systemDesign],
  ];
  return entries
    .filter(([, v]) => typeof v === "number")
    .map(([id, v]) => ({
      id,
      name: LEGACY_DIMENSION_NAMES[id] ?? id,
      score100: Math.round(v as number),
      anchorLevel: null,
      evidence: [],
      rationale: "Pre-rubric score: no per-dimension evidence was captured for this session.",
      confidence: "low" as const,
      improvement: "Re-run this interview type to get an evidence-grounded assessment.",
    }));
}

// The legacy verdict used to be turned into a display label here — "No Hire
// (legacy)", "Strong Hire (legacy)" — and that string was rendered by
// EvaluationView, the dashboard list, and the printable dossier. Removing the
// council card was therefore only half the job: the verdict survived as a
// readiness label. A legacy row now reports no readiness at all, which the three
// surfaces already handle ("Legacy"), because the current model has no verdict to
// map and N2 forbids inventing one.


export function toEvaluationView(interview: Interview): EvaluationView {
  const v2 = interview.evaluationV2 as EvaluationV2 | undefined;
  if (v2 && Array.isArray(v2.dimensions) && v2.dimensions.length > 0) {
    return {
      kind: "v2",
      legacy: false,
      rubricId: v2.rubricId ?? null,
      readinessLabel: v2.readiness,
      readinessRationale: v2.readinessRationale,
      average: evaluationAverage(v2.dimensions),
      confidence: overallConfidence(v2.dimensions),
      dimensions: v2.dimensions.map((d) => ({
        id: d.id,
        name: DIMENSION_LABELS[d.id] ?? d.id,
        score100: Math.min(100, Math.max(0, d.score * 20)),
        anchorLevel: d.score,
        evidence: d.evidence,
        rationale: d.rationale,
        confidence: d.confidence,
        improvement: d.improvement,
        evidenceQuotes: d.evidence_quotes ?? d.evidence,
        confidenceLevel: d.confidence_level ?? d.confidence,
        abstentionFlag: d.abstention_flag ?? null,
      })),
      strengths: v2.strengths ?? [],
      weaknesses: v2.weaknesses ?? [],
      nextDrills: v2.nextDrills ?? [],
      staffRewrites: v2.staff_level_rewrite ?? [],
      killerFollowups: v2.next_killer_followups ?? [],
      disclaimer: null, // V2 UI renders the standard disclaimer itself.
    };
  }
  if (interview.radarScores || interview.hireVerdict || interview.qaReview) {
    const dims = legacyDimensions(interview);
    const avg = dims.length > 0 ? Math.round(dims.reduce((a, d) => a + d.score100, 0) / dims.length) : null;
    return {
      kind: "legacy",
      legacy: true,
      rubricId: null,
      readinessLabel: null,
      readinessRationale: interview.verdictRationale ?? null,
      average: avg,
      confidence: "low",
      dimensions: dims,
      strengths: [],
      weaknesses: [],
      nextDrills: [],
      staffRewrites: [],
      killerFollowups: [],
      disclaimer: "Legacy assessment (pre-rubric): scores were generated without anchored criteria or captured evidence.",
    };
  }
  return {
    kind: "none",
    legacy: false,
    rubricId: null,
    readinessLabel: null,
    readinessRationale: null,
    average: null,
    confidence: null,
    dimensions: [],
    strengths: [],
    weaknesses: [],
    nextDrills: [],
    staffRewrites: [],
    killerFollowups: [],
    disclaimer: null,
  };
}

/** Deterministic view model for an evaluation that has no Interview row (demo). */
export function toEvaluationViewFromEvaluation(v2: EvaluationV2): EvaluationView {
  return {
    kind: "v2",
    legacy: false,
    rubricId: v2.rubricId,
    readinessLabel: v2.readiness,
    readinessRationale: v2.readinessRationale,
    average: evaluationAverage(v2.dimensions),
    confidence: overallConfidence(v2.dimensions),
    dimensions: v2.dimensions.map((d) => ({
      id: d.id,
      name: DIMENSION_LABELS[d.id] ?? d.id,
      score100: Math.min(100, Math.max(0, d.score * 20)),
      anchorLevel: d.score,
      evidence: d.evidence,
      rationale: d.rationale,
      confidence: d.confidence,
      improvement: d.improvement,
      evidenceQuotes: d.evidence_quotes ?? d.evidence,
      confidenceLevel: d.confidence_level ?? d.confidence,
      abstentionFlag: d.abstention_flag ?? null,
    })),
    strengths: v2.strengths ?? [],
    weaknesses: v2.weaknesses ?? [],
    nextDrills: v2.nextDrills ?? [],
    staffRewrites: v2.staff_level_rewrite ?? [],
    killerFollowups: v2.next_killer_followups ?? [],
    disclaimer: null,
  };
}

/** Unified session score: V2 dimension mean, else legacy radar mean, else null. */
export function sessionScore(interview: Interview): number | null {
  return toEvaluationView(interview).average;
}
