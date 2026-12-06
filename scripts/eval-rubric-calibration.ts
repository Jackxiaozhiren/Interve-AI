/**
 * Pure measurement layer for the Eval-the-Evaluator harness.
 *
 * No model calls, no file writes, no aliases: every function here is arithmetic
 * over numbers the live run already produced, so it can be unit-tested against
 * fixtures and so a calibration report cannot contain a statistic that nothing
 * computed. The live driver is `evals/rubric-calibration.eval.test.ts`; the npm
 * scripts `rubric:calibrate:dry` / `rubric:calibrate` run it.
 *
 * Explicitly out of scope: inventing scores. When no API key is configured the
 * dry lane asserts the harness and the dataset and stops — an unmeasured
 * "calibration" would be worse than none.
 */

export type Level = "weak" | "mid" | "staff";

export interface SampleObservation {
  sampleId: string;
  track: string;
  level: Level;
  /** 0-based repeat index. */
  run: number;
  /** Per-dimension 1-5 anchor scores. */
  dimensions: Record<string, number>;
  /** Mean anchor × 20, the UI scale, used for all comparisons here. */
  average: number;
  /** Evidence quotes exactly as the evaluator emitted them. */
  quotes: string[];
  readiness: string;
}

export interface CalibrationReport {
  generatedAt: string;
  model: string;
  runsPerSample: number;
  observations: SampleObservation[];
  perSample: { sampleId: string; track: string; level: Level; mean: number; sd: number }[];
  spearman: number;
  monotonicViolations: string[];
  deltas: { track: string; midMinusWeak: number; staffMinusMid: number }[];
  icc: number | null;
  evidence: { hitRate: number; total: number; hits: number; misses: string[] };
  readinessByLevel: Record<Level, Record<string, number>>;
}

export function mean(values: number[]): number {
  if (values.length === 0) return Number.NaN;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** Sample standard deviation (n-1). Zero for a single value. */
export function stdev(values: number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  return Math.sqrt(values.reduce((a, b) => a + (b - m) ** 2, 0) / (values.length - 1));
}

/** Ranks with ties averaged — required before Pearson-in-Spearman. */
export function ranks(values: number[]): number[] {
  const sorted = values
    .map((value, index) => ({ value, index }))
    .sort((a, b) => a.value - b.value);
  const out = new Array<number>(values.length).fill(0);
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1].value === sorted[i].value) j++;
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) out[sorted[k].index] = avgRank;
    i = j + 1;
  }
  return out;
}

/**
 * Spearman's rho.
 *
 * Chosen over Pearson because the expectation is ordinal — "staff should beat
 * mid should beat weak" — and the anchor scale is not an interval scale. Returns
 * NaN for fewer than two pairs or a constant vector, which the report renders as
 * "not computable" instead of a fabricated 0.
 */
export function spearman(xs: number[], ys: number[]): number {
  if (xs.length !== ys.length || xs.length < 2) return Number.NaN;
  const rx = ranks(xs);
  const ry = ranks(ys);
  const mx = mean(rx);
  const my = mean(ry);
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < rx.length; i++) {
    const a = rx[i] - mx;
    const b = ry[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  if (dx === 0 || dy === 0) return Number.NaN;
  return num / Math.sqrt(dx * dy);
}

/**
 * ICC(1,1) — one-way random effects, single measurement.
 *
 * This is the number that answers "would a second run of the same transcript get
 * the same score?" It is computed from balanced groups only (equal repeats per
 * sample); unbalanced input returns null rather than a silent approximation.
 */
export function icc1(groups: number[][]): number | null {
  if (groups.length < 2) return null;
  const k = groups[0].length;
  if (k < 2) return null;
  if (groups.some((g) => g.length !== k)) return null;

  const all = groups.flat();
  const grand = mean(all);
  const g = groups.length;
  const n = all.length;

  const msb = (k * groups.reduce((acc, group) => acc + (mean(group) - grand) ** 2, 0)) / (g - 1);
  const msw =
    groups.reduce((acc, group) => {
      const m = mean(group);
      return acc + group.reduce((sum, value) => sum + (value - m) ** 2, 0);
    }, 0) /
    (n - g);

  const denom = msb + (k - 1) * msw;
  if (!Number.isFinite(denom) || denom === 0) return null;
  return (msb - msw) / denom;
}

/** Group means per (track, level), plus the two adjacent steps per track. */
export function groupDeltas(
  observations: Pick<SampleObservation, "track" | "level" | "average">[]
): { track: string; midMinusWeak: number; staffMinusMid: number }[] {
  const tracks = [...new Set(observations.map((o) => o.track))];
  return tracks.map((track) => {
    const at = (level: Level) => {
      const values = observations.filter((o) => o.track === track && o.level === level).map((o) => o.average);
      return values.length > 0 ? mean(values) : Number.NaN;
    };
    return {
      track,
      midMinusWeak: at("mid") - at("weak"),
      staffMinusMid: at("staff") - at("mid"),
    };
  });
}

/**
 * Strict monotonicity: staff > mid > weak for every track.
 *
 * Strict, not ">=", because a tie is indistinguishable from a saturated scale —
 * if mid and staff both score 92 the instrument cannot tell them apart, and
 * calling that a pass would hide exactly the defect this harness exists to find.
 */
export function monotonicViolations(
  observations: Pick<SampleObservation, "track" | "level" | "average">[]
): string[] {
  const violations: string[] = [];
  for (const delta of groupDeltas(observations)) {
    if (!(delta.midMinusWeak > 0)) {
      violations.push(`${delta.track}: mid-weak = ${delta.midMinusWeak.toFixed(2)} (must be > 0)`);
    }
    if (!(delta.staffMinusMid > 0)) {
      violations.push(`${delta.track}: staff-mid = ${delta.staffMinusMid.toFixed(2)} (must be > 0)`);
    }
  }
  return violations;
}

/** Whitespace-folded, case-sensitive substring test — "verbatim" without penalising wrapping. */
function fold(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function evidenceHitRate(
  quotes: string[],
  corpus: string
): { hitRate: number; total: number; hits: number; misses: string[] } {
  const haystack = fold(corpus);
  const misses: string[] = [];
  let hits = 0;
  for (const quote of quotes) {
    if (!quote || !fold(quote)) continue;
    if (haystack.includes(fold(quote))) hits++;
    else misses.push(quote.slice(0, 160));
  }
  const total = hits + misses.length;
  return { hitRate: total === 0 ? 0 : hits / total, total, hits, misses };
}

export function readinessDistribution(
  observations: Pick<SampleObservation, "level" | "readiness">[]
): Record<Level, Record<string, number>> {
  const out: Record<Level, Record<string, number>> = { weak: {}, mid: {}, staff: {} };
  for (const o of observations) {
    out[o.level][o.readiness] = (out[o.level][o.readiness] ?? 0) + 1;
  }
  return out;
}

/** Provisional acceptance bars, stated in the report so a miss is visible. */
export const CALIBRATION_BARS = {
  spearman: 0.8,
  minEvidenceHitRate: 0.95,
  minIcc: 0.6,
  minAdjacentDelta: 5,
} as const;

export function buildReport(input: {
  observations: SampleObservation[];
  model: string;
  runsPerSample: number;
  /** Verbatim sample text per sample id, used for the evidence hit test. */
  corpus: Record<string, string>;
  generatedAt?: string;
}): CalibrationReport {
  const { observations } = input;
  const ids = [...new Set(observations.map((o) => o.sampleId))];
  const perSample = ids.map((id) => {
    const rows = observations.filter((o) => o.sampleId === id);
    const values = rows.map((r) => r.average);
    return {
      sampleId: id,
      track: rows[0].track,
      level: rows[0].level,
      mean: mean(values),
      sd: stdev(values),
    };
  });

  const levelRank: Record<Level, number> = { weak: 1, mid: 2, staff: 3 };
  const expected = perSample.map((s) => levelRank[s.level]);
  const observed = perSample.map((s) => s.mean);

  const grouped = ids.map((id) =>
    observations.filter((o) => o.sampleId === id).sort((a, b) => a.run - b.run).map((o) => o.average)
  );

  const quotes = observations.flatMap((o) => o.quotes);
  const corpus = ids.map((id) => input.corpus[id] ?? "").join("\n");

  return {
    generatedAt: input.generatedAt ?? new Date().toISOString(),
    model: input.model,
    runsPerSample: input.runsPerSample,
    observations,
    perSample,
    spearman: spearman(observed, expected),
    monotonicViolations: monotonicViolations(observations),
    deltas: groupDeltas(observations),
    icc: icc1(grouped),
    evidence: evidenceHitRate(quotes, corpus),
    readinessByLevel: readinessDistribution(observations),
  };
}

/** The report, as the document a reviewer reads. Numbers are the only claims. */
export function renderCalibrationMarkdown(report: CalibrationReport): string {
  const fmt = (n: number, digits = 2) => (Number.isFinite(n) ? n.toFixed(digits) : "n/a");
  const pass = (ok: boolean) => (ok ? "PASS" : "FAIL");
  const spearmanOk = report.spearman >= CALIBRATION_BARS.spearman;
  const evidenceOk = report.evidence.hitRate >= CALIBRATION_BARS.minEvidenceHitRate;
  const iccOk = report.icc !== null && report.icc >= CALIBRATION_BARS.minIcc;
  const monotonicOk = report.monotonicViolations.length === 0;

  const lines: string[] = [];
  lines.push("# Rubric V2 校准报告（Eval the Evaluator）");
  lines.push("");
  lines.push(
    "> 本文件由 `npm run rubric:calibrate` 生成，内容是**实测数字**：模型在 12 个合成候选人样本（4 赛道 × weak/mid/staff 三档）上的真实评分。无 API Key 时脚本只做结构校验（`rubric:calibrate:dry`），不会写入本文件，也不会补任何数字。"
  );
  lines.push("");
  lines.push(`- 生成时间：${report.generatedAt}`);
  lines.push(`- 模型：\`${report.model}\``);
  lines.push(`- 每个样本重跑次数：${report.runsPerSample}`);
  lines.push(`- 样本数：${report.perSample.length}`);
  lines.push("");
  lines.push("## 验收条（provisional，写死在这里以便 FAIL 可见）");
  lines.push("");
  lines.push("| 指标 | 门槛 | 实测 | 结论 |");
  lines.push("| --- | --- | --- | --- |");
  lines.push(`| Spearman 秩相关（档位 vs 均分） | ≥ ${CALIBRATION_BARS.spearman} | ${fmt(report.spearman, 3)} | ${pass(spearmanOk)} |`);
  lines.push(`| 组间单调性（每赛道 staff > mid > weak） | 无违反 | ${report.monotonicViolations.length} 条违反 | ${pass(monotonicOk)} |`);
  lines.push(`| 证据原文命中率 | ≥ ${(CALIBRATION_BARS.minEvidenceHitRate * 100).toFixed(0)}% | ${(report.evidence.hitRate * 100).toFixed(1)}%（${report.evidence.hits}/${report.evidence.total}） | ${pass(evidenceOk)} |`);
  lines.push(`| 跨次一致性 ICC(1,1) | ≥ ${CALIBRATION_BARS.minIcc} | ${report.icc === null ? "n/a" : fmt(report.icc, 3)} | ${pass(iccOk)} |`);
  lines.push("");
  lines.push("## 每档均分（0-100 派生分）");
  lines.push("");
  lines.push("| 样本 | 赛道 | 档位 | 均分 | 标准差 |");
  lines.push("| --- | --- | --- | --- | --- |");
  for (const sample of report.perSample) {
    lines.push(`| ${sample.sampleId} | ${sample.track} | ${sample.level} | ${fmt(sample.mean, 1)} | ${fmt(sample.sd, 2)} |`);
  }
  lines.push("");
  lines.push("## 相邻档位差（每赛道）");
  lines.push("");
  lines.push("| 赛道 | mid − weak | staff − mid |");
  lines.push("| --- | --- | --- |");
  for (const delta of report.deltas) {
    lines.push(`| ${delta.track} | ${fmt(delta.midMinusWeak, 1)} | ${fmt(delta.staffMinusMid, 1)} |`);
  }
  lines.push("");
  if (report.monotonicViolations.length > 0) {
    lines.push("### 单调性违反明细");
    lines.push("");
    for (const violation of report.monotonicViolations) lines.push(`- ${violation}`);
    lines.push("");
  }
  lines.push("## 证据引用（零幻觉检查）");
  lines.push("");
  lines.push(
    `评测器共给出 ${report.evidence.total} 条证据引用，其中 ${report.evidence.hits} 条能在候选人原文中精确匹配（空白折叠、大小写敏感）。`
  );
  if (report.evidence.misses.length > 0) {
    lines.push("");
    lines.push("未被原文匹配的引用（前若干条）：");
    lines.push("");
    for (const miss of report.evidence.misses.slice(0, 12)) lines.push(`- \`${miss}\``);
  }
  lines.push("");
  lines.push("## Readiness 分布");
  lines.push("");
  lines.push("| 档位 | readiness | 次数 |");
  lines.push("| --- | --- | --- |");
  for (const level of ["weak", "mid", "staff"] as Level[]) {
    const entries = Object.entries(report.readinessByLevel[level] ?? {});
    if (entries.length === 0) {
      lines.push(`| ${level} | （无数据） | 0 |`);
      continue;
    }
    for (const [readiness, count] of entries) lines.push(`| ${level} | ${readiness} | ${count} |`);
  }
  lines.push("");
  lines.push("## 方法边界（必须一起读）");
  lines.push("");
  lines.push("- 样本是**合成**的：它们检验评分器能否区分档位，不检验候选人分布。");
  lines.push("- 单模型、单温度、有限重跑：ICC 与方差只说明**该配置下**的稳定性，外推到其他模型需要重跑。");
  lines.push("- Spearman 用 12 个样本点，置信区间宽；门槛是工程下限，不是学术结论。");
  lines.push("- 未命中证据不等于幻觉：引用可能来自多模态 artifacts，而非 transcript。命中率是下界。");
  lines.push("");
  return lines.join("\n");
}
