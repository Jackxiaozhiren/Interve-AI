/**
 * Typed view over the 61-case benchmark bank, grouped into scenario packs.
 *
 * Files live outside `src/` on purpose: contributors can add a case and run
 * `npm run content:validate` without touching product code. This generated
 * import registry keeps the runtime bundle tree-shakeable and is rewritten by
 * the case authoring script whenever the bank changes.
 *
 * `track` remains the scoring lane (it selects a calibrated rubric and the
 * onboarding route) so historical sessions keep resolving to the same
 * standard. `domain` is the newer, orthogonal browsing dimension: the original
 * 52 cases predate it and are read as `tech-data` by `domainOf()`.
 */
import type { InterviewTrack } from "@/ai/interview/types";
import type { CodeChallenge, DataTable } from "@/lib/code-check/types";
import case1 from "../../content/cases/ds-srm-bucket-contamination.json";
import case2 from "../../content/cases/ds-two-sided-pricing.json";
import case3 from "../../content/cases/ds-attribution-simpson.json";
import case4 from "../../content/cases/ds-northstar-guardrail.json";
import case5 from "../../content/cases/ds-retention-window-sql.json";
import case6 from "../../content/cases/ds-dau-definition-drift.json";
import case7 from "../../content/cases/ds-latency-revenue.json";
import case8 from "../../content/cases/ds-upgrade-confounding.json";
import case9 from "../../content/cases/ds-promotion-forecast.json";
import case10 from "../../content/cases/ds-network-holdout.json";
import case11 from "../../content/cases/ds-returning-streak-sql.json";
import case12 from "../../content/cases/ml-ranking-label-leak.json";
import case13 from "../../content/cases/ml-rag-groundedness.json";
import case14 from "../../content/cases/ml-fraud-threshold.json";
import case15 from "../../content/cases/ml-feature-drift-embedding.json";
import case16 from "../../content/cases/ml-llm-cost-latency.json";
import case17 from "../../content/cases/ml-feature-store-design.json";
import case18 from "../../content/cases/ml-agent-tool-contract.json";
import case19 from "../../content/cases/ml-calibration-drift.json";
import case20 from "../../content/cases/ml-canary-rollback.json";
import case21 from "../../content/cases/ml-search-label-bias.json";
import case22 from "../../content/cases/ml-streaming-train-serving-skew.json";
import case23 from "../../content/cases/quant-base-rate-bayes.json";
import case24 from "../../content/cases/quant-montecarlo-variance.json";
import case25 from "../../content/cases/quant-bh-fdr.json";
import case26 from "../../content/cases/quant-covariate-shift-conformal.json";
import case27 from "../../content/cases/quant-autocorr-meanrev.json";
import case28 from "../../content/cases/quant-option-gamma-vega.json";
import case29 from "../../content/cases/quant-orderbook-adverse-selection.json";
import case30 from "../../content/cases/quant-backtest-survivorship.json";
import case31 from "../../content/cases/quant-risk-parity-regime.json";
import case32 from "../../content/cases/quant-optional-stopping.json";
import case33 from "../../content/cases/quant-credit-reject-inference.json";
import case34 from "../../content/cases/swe-distributed-rate-limiter.json";
import case35 from "../../content/cases/swe-webhook-idempotency.json";
import case36 from "../../content/cases/swe-feed-fanout.json";
import case37 from "../../content/cases/swe-log-pipeline.json";
import case38 from "../../content/cases/swe-thundering-herd.json";
import case39 from "../../content/cases/swe-event-ordering.json";
import case40 from "../../content/cases/swe-cron-at-least-once.json";
import case41 from "../../content/cases/grad-stats-project-defense.json";
import case42 from "../../content/cases/grad-ml-ablation.json";
import case43 from "../../content/cases/grad-cs-systems-defense.json";
import case44 from "../../content/cases/grad-ds-causal-project.json";
import case45 from "../../content/cases/ds-funnel-drop.json";
import case46 from "../../content/cases/ds-metric-move.json";
import case47 from "../../content/cases/llm-agent-eval.json";
import case48 from "../../content/cases/ml-recall-live-drop.json";
import case49 from "../../content/cases/quant-sharpe-overfit.json";
import case50 from "../../content/cases/quant-var-stress.json";
import case51 from "../../content/cases/swe-short-link.json";
import case52 from "../../content/cases/grad-research-fit.json";
import case53 from "../../content/cases/qf-cvar-hedge-unwind.json";
import case54 from "../../content/cases/qf-open-execution-alpha.json";
import case55 from "../../content/cases/qf-ecl-stage-migration.json";
import case56 from "../../content/cases/bs-packaging-price-migration.json";
import case57 from "../../content/cases/bs-blended-cac-channel-decay.json";
import case58 from "../../content/cases/bs-take-rate-gmv-leak.json";
import case59 from "../../content/cases/rd-ablation-seed-variance.json";
import case60 from "../../content/cases/rd-leaderboard-contamination.json";
import case61 from "../../content/cases/rd-underpowered-significance.json";

export interface CaseQuestion {
  id: string;
  prompt: string;
  why: string;
}

export interface CaseSeoPitfall {
  name: string;
  detail: string;
}

/** Scenario pack a case belongs to. The four legacy tracks sit inside tech-data. */
export type CaseDomain = "tech-data" | "quant-finance" | "business-strategy" | "research-defense";

export const CASE_DOMAINS: CaseDomain[] = [
  "tech-data",
  "quant-finance",
  "business-strategy",
  "research-defense",
];

/**
 * Declarative Copilot trap shipped inside a case file. `src/lib/agentic/traps.ts`
 * gives these precedence over the built-in bank, so a scenario pack can carry
 * its own interference without a product-code change.
 */
export interface CaseCopilotTrap {
  trapId: string;
  kind: string;
  labelZh: string;
  code: string;
  summary: string;
  handwave: string;
  flawZh: string;
  fixSignals: string[];
  probeZh: string;
}

export interface CaseBankCase {
  id: string;
  version: string;
  slug: string;
  track: InterviewTrack["id"];
  /** Absent on the original 52 cases; `domainOf()` reads those as tech-data. */
  domain?: CaseDomain;
  packId?: string;
  title: string;
  company_style: string;
  difficulty: "Mid" | "Senior" | "Staff";
  skills: string[];
  language: "en" | "zh";
  context: {
    situation: string;
    dataSummary: string;
    schema: string[];
    trap: string;
  };
  questions: CaseQuestion[];
  tools: { monaco: boolean; tldraw: boolean };
  /** A track id or a domain rubric id; content/rubrics holds both. */
  rubricId: InterviewTrack["id"] | string;
  evidenceExpectations: string[];
  bilingual: { en: string; zh: string };
  /** Optional structured sample tables for the Data Context Drawer. */
  tables?: DataTable[];
  /** Optional local code challenge with deterministic checks. */
  codeChallenge?: CodeChallenge;
  /** Optional declarative Copilot trap (scenario-pack authored). */
  copilotTrap?: CaseCopilotTrap;
  /** Public SEO preview fields; the full answer stays gated. */
  seo: { title: string; description: string; dimensions: string[]; pitfalls: CaseSeoPitfall[] };
  /** Staff-level benchmark answer, never rendered on public pages. */
  staffAnswer: { approach: string; signals: string[]; rewrite: string };
}

export const CASES: CaseBankCase[] = [
  case45,
  case46,
  case47,
  case48,
  case49,
  case50,
  case51,
  case52,
  case1,
  case2,
  case3,
  case4,
  case5,
  case6,
  case7,
  case8,
  case9,
  case10,
  case11,
  case12,
  case13,
  case14,
  case15,
  case16,
  case17,
  case18,
  case19,
  case20,
  case21,
  case22,
  case23,
  case24,
  case25,
  case26,
  case27,
  case28,
  case29,
  case30,
  case31,
  case32,
  case33,
  case34,
  case35,
  case36,
  case37,
  case38,
  case39,
  case40,
  case41,
  case42,
  case43,
  case44,
  case53,
  case54,
  case55,
  case56,
  case57,
  case58,
  case59,
  case60,
  case61,
] as CaseBankCase[];

export function casesForTrack(track: InterviewTrack["id"]): CaseBankCase[] {
  return CASES.filter((c) => c.track === track);
}

/** The domain a case belongs to; the original bank predates the field. */
export function domainOf(item: Pick<CaseBankCase, "domain"> | undefined): CaseDomain {
  return item?.domain ?? "tech-data";
}

export function casesForDomain(domain: CaseDomain): CaseBankCase[] {
  return CASES.filter((c) => domainOf(c) === domain);
}

/** Cases are ordered newest-first inside a pack so the demo opens a fresh case. */
export function launchCaseForDomain(domain: CaseDomain): CaseBankCase {
  const found = casesForDomain(domain)[0];
  if (!found) throw new Error(`No benchmark case for domain ${domain}`);
  return found;
}

export function caseBySlug(slug: string): CaseBankCase | undefined {
  return CASES.find((c) => c.slug === slug || c.id === slug);
}

/** Bounded text projection of the sample tables for the Rubric evidence envelope. */
export function caseDataContextText(item: CaseBankCase): string {
  return (item.tables ?? []).map((table) => [
    `Table ${table.name}: ${table.description}`,
    `Columns: ${table.columns.map((c) => `${c.name} ${c.type}${c.description ? ` (${c.description})` : ""}`).join("; ")}`,
    `Sample rows: ${JSON.stringify(table.rows.slice(0, 10))}`,
    table.metricNote ? `Metric note: ${table.metricNote}` : "",
  ].filter(Boolean).join("\n")).join("\n\n").slice(0, 4000);
}

export function primaryCaseForTrack(track: InterviewTrack["id"]): CaseBankCase {
  const found = casesForTrack(track)[0];
  if (!found) throw new Error(`No benchmark case for track ${track}`);
  return found;
}
