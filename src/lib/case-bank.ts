/**
 * Typed view over the community-contributable JSON case bank.
 *
 * Files live outside `src/` on purpose: contributors can add a case and run
 * `npm run content:validate` without touching product code. This module is the
 * single import boundary and keeps the runtime tree-shakeable.
 */
import type { InterviewTrack } from "@/ai/interview/types";
import type { CodeChallenge, DataTable } from "@/lib/code-check/types";
import dsMetric from "../../content/cases/ds-metric-move.json";
import dsFunnel from "../../content/cases/ds-funnel-drop.json";
import mlRecall from "../../content/cases/ml-recall-live-drop.json";
import mlAgent from "../../content/cases/llm-agent-eval.json";
import quantSharpe from "../../content/cases/quant-sharpe-overfit.json";
import quantVar from "../../content/cases/quant-var-stress.json";
import sweShortLink from "../../content/cases/swe-short-link.json";
import gradResearch from "../../content/cases/grad-research-fit.json";

export interface CaseQuestion {
  id: string;
  prompt: string;
  why: string;
}

export interface CaseBankCase {
  id: string;
  version: string;
  track: InterviewTrack["id"];
  title: string;
  language: "en" | "zh";
  context: {
    situation: string;
    dataSummary: string;
    schema: string[];
    trap: string;
  };
  questions: CaseQuestion[];
  tools: { monaco: boolean; tldraw: boolean };
  rubricId: InterviewTrack["id"];
  evidenceExpectations: string[];
  bilingual: { en: string; zh: string };
  /** Optional structured sample tables for the Data Context Drawer. */
  tables?: DataTable[];
  /** Optional local code challenge with deterministic checks. */
  codeChallenge?: CodeChallenge;
}

export const CASES: CaseBankCase[] = [
  dsMetric, dsFunnel, mlRecall, mlAgent, quantSharpe, quantVar, sweShortLink, gradResearch,
] as CaseBankCase[];

export function casesForTrack(track: InterviewTrack["id"]): CaseBankCase[] {
  return CASES.filter((c) => c.track === track);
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
