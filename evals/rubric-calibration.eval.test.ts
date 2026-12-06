/**
 * Eval-the-Evaluator: the Rubric V2 calibration harness (2026.2 Phase 3).
 *
 * Two lanes in one file, because the dry lane is the live lane's integrity check
 * and splitting them would let them drift:
 *
 * - **dry** (always runs, zero API calls): dataset shape, rubric wiring, verbatim
 *   evidence, and the statistics themselves against hand-computed fixtures. This
 *   is what `npm run rubric:calibrate:dry` executes, and it is safe offline.
 * - **live** (opt-in: `RUBRIC_CALIBRATE=write` + a key): 12 synthetic candidates
 *   × N repeats through the REAL /api/analyze-interview handler, then
 *   Spearman / monotonicity / ICC / evidence-hit-rate, written to
 *   docs/RUBRIC_CALIBRATION.md by `npm run rubric:calibrate`.
 *
 * The live lane never fabricates: without a key it skips, and the report is only
 * written from observations that actually came back.
 */
import { describe, it, expect } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  CALIBRATION_ORDER,
  CALIBRATION_SAMPLES,
  CALIBRATION_TRACKS,
  type CalibrationLevel,
  type CalibrationSample,
} from "./rubric-calibration-samples";
import { RUBRICS, selectRubricId } from "../src/ai/rubrics";
import { evalEnv, evaluateTranscript } from "./runner";
import {
  CALIBRATION_BARS,
  buildReport,
  evidenceHitRate,
  groupDeltas,
  icc1,
  monotonicViolations,
  ranks,
  renderCalibrationMarkdown,
  spearman,
  type SampleObservation,
} from "../scripts/eval-rubric-calibration";

const fold = (text: string) => text.replace(/\s+/g, " ").trim();

function sampleText(sample: CalibrationSample): string {
  return [
    ...sample.transcript.map((turn) => `${turn.question}\n${turn.answer}`),
    sample.artifact ?? "",
  ].join("\n");
}

function messages(sample: CalibrationSample) {
  return sample.transcript.flatMap((turn) => [
    { role: "user", content: turn.question },
    { role: "assistant", content: turn.answer },
  ]);
}

// --------------------------------------------------------------------- dry
describe("calibration dataset (dry — zero API calls)", () => {
  it("covers four tracks at three authored levels, with unique ids", () => {
    expect(CALIBRATION_SAMPLES).toHaveLength(CALIBRATION_TRACKS.length * CALIBRATION_ORDER.length);
    const ids = new Set(CALIBRATION_SAMPLES.map((s) => s.id));
    expect(ids.size).toBe(CALIBRATION_SAMPLES.length);
    for (const track of CALIBRATION_TRACKS) {
      const levels = CALIBRATION_SAMPLES.filter((s) => s.track === track).map((s) => s.level).sort();
      expect(levels, `${track} levels`).toEqual([...CALIBRATION_ORDER].sort());
    }
  });

  it("pins a rubric that exists, and the framework resolves to it", () => {
    for (const sample of CALIBRATION_SAMPLES) {
      expect(RUBRICS[sample.rubricId], `${sample.id} rubric`).toBeDefined();
      expect(selectRubricId(sample.framework), `${sample.id} framework → rubric`).toBe(sample.rubricId);
    }
  });

  it("keeps every key-evidence sentence verbatim in the sample's own text", () => {
    const bad: string[] = [];
    for (const sample of CALIBRATION_SAMPLES) {
      const body = fold(sampleText(sample));
      for (const quote of sample.keyEvidence) {
        if (!body.includes(fold(quote))) bad.push(`${sample.id}: "${quote.slice(0, 60)}"`);
      }
    }
    expect(bad, "keyEvidence must exist verbatim, or the evidence test measures nothing").toEqual([]);
  });

  it("never lets a sample announce its own level", () => {
    // A transcript that says "as a weak answer" would score itself.
    const hits = CALIBRATION_SAMPLES.filter((sample) =>
      /\b(?:weak|mid|staff)\b/i.test(sampleText(sample))
    ).map((sample) => sample.id);
    expect(hits).toEqual([]);
  });

  it("has enough substance per level that a rubric can actually grade it", () => {
    for (const sample of CALIBRATION_SAMPLES) {
      const chars = sampleText(sample).length;
      expect(chars, `${sample.id} is too thin to grade`).toBeGreaterThan(180);
    }
  });
});

describe("the statistics themselves (fixtures, not vibes)", () => {
  it("ranks ties by average rank", () => {
    expect(ranks([10, 20, 20, 30])).toEqual([1, 2.5, 2.5, 4]);
  });

  it("returns 1 for a perfectly ordered vector and -1 for its reverse", () => {
    expect(spearman([1, 2, 3, 4], [10, 20, 30, 40])).toBeCloseTo(1, 10);
    expect(spearman([1, 2, 3, 4], [40, 30, 20, 10])).toBeCloseTo(-1, 10);
  });

  it("reports NaN instead of a fake zero when a vector is constant", () => {
    expect(Number.isNaN(spearman([1, 1, 1], [1, 2, 3]))).toBe(true);
  });

  it("finds a monotonicity violation when staff collapses onto mid", () => {
    const flat = [
      { track: "t", level: "weak" as CalibrationLevel, average: 40 },
      { track: "t", level: "mid" as CalibrationLevel, average: 70 },
      { track: "t", level: "staff" as CalibrationLevel, average: 70 },
    ];
    expect(monotonicViolations(flat)).toHaveLength(1);
    expect(groupDeltas(flat)[0].midMinusWeak).toBe(30);
  });

  it("computes ICC(1,1) = 1 for identical repeats and rejects unbalanced input", () => {
    expect(icc1([[70, 70], [80, 80], [90, 90]])).toBeCloseTo(1, 6);
    expect(icc1([[70], [80, 81]])).toBeNull();
  });

  it("counts only quotes that appear verbatim after folding whitespace", () => {
    const result = evidenceHitRate(
      ["I would check retention", "something the candidate never said"],
      "… I would check\nretention by cohort …"
    );
    expect(result.hits).toBe(1);
    expect(result.total).toBe(2);
    expect(result.hitRate).toBeCloseTo(0.5, 6);
  });
});

// -------------------------------------------------------------------- live
const env = evalEnv(CALIBRATION_SAMPLES.length * Number(process.env.RUBRIC_CALIBRATION_RUNS ?? 2) + 2);
const liveEnabled = process.env.RUBRIC_CALIBRATE === "write" && env.ready;
const live = liveEnabled ? describe : describe.skip;
const runsPerSample = Math.max(1, Math.min(4, Number(process.env.RUBRIC_CALIBRATION_RUNS ?? 2)));
const observations: SampleObservation[] = [];

if (!liveEnabled) {
  console.log(
    `[rubric-calibration] live lane skipped: ${
      process.env.RUBRIC_CALIBRATE === "write" ? env.reason : "set RUBRIC_CALIBRATE=write to run it"
    }`
  );
}

live("live calibration against Rubric V2", () => {
  for (const track of CALIBRATION_TRACKS) {
    it(`collects ${track} (3 samples × ${runsPerSample})`, async () => {
      const samples = CALIBRATION_SAMPLES.filter((s) => s.track === track);
      for (const [index, sample] of samples.entries()) {
        for (let run = 0; run < runsPerSample; run++) {
          const result = await evaluateTranscript(messages(sample), sample.framework, {
            ip: `10.78.${index}.${run + 1}`,
          });
          const dimensions: Record<string, number> = {};
          for (const dimension of result.dimensions) dimensions[dimension.id] = dimension.score;
          const scores = result.dimensions.map((d) => d.score * 20);
          observations.push({
            sampleId: sample.id,
            track,
            level: sample.level,
            run,
            dimensions,
            average: scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0,
            quotes: result.dimensions.flatMap((d) => d.evidence ?? []),
            readiness: result.readiness,
          });
        }
      }
      expect(observations.filter((o) => o.track === track).length).toBe(samples.length * runsPerSample);
    }, 900_000);
  }

  it("writes docs/RUBRIC_CALIBRATION.md from measured observations", () => {
    expect(observations.length, "every sample must have produced an observation").toBe(
      CALIBRATION_SAMPLES.length * runsPerSample
    );
    const corpus: Record<string, string> = {};
    for (const sample of CALIBRATION_SAMPLES) corpus[sample.id] = sampleText(sample);

    const report = buildReport({
      observations,
      model: process.env.CALIBRATION_MODEL ?? "glm-4-flash",
      runsPerSample,
      corpus,
    });

    const target = resolve(process.cwd(), "docs/RUBRIC_CALIBRATION.md");
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, renderCalibrationMarkdown(report), "utf8");

    // Measured, not asserted-as-desirable: a miss is a finding about the rubric.
    expect(report.monotonicViolations, "monotonicity").toEqual([]);
    expect(report.spearman, "Spearman rho").toBeGreaterThanOrEqual(CALIBRATION_BARS.spearman);
    expect(report.evidence.hitRate, "evidence hit rate").toBeGreaterThanOrEqual(
      CALIBRATION_BARS.minEvidenceHitRate
    );
    expect(report.icc ?? 0, "ICC(1,1)").toBeGreaterThanOrEqual(CALIBRATION_BARS.minIcc);
  }, 120_000);
});
