/**
 * Typed view over the public Agentic trap benchmark suite.
 *
 * The suite is a *protocol*, not a leaderboard: it declares the taxonomy, the
 * scoring rules and the exact copilot artifacts pulled from the case bank.
 * Model results live in `content/benchmarks/results/*.json` and are only
 * written by `scripts/eval-agentic-traps.ts` after a real run — this module
 * never invents a number for a model that has not been measured.
 */
import suite from "../../../content/benchmarks/agentic-trap-suite.json";

export interface TrapTaxonomy {
  id: string;
  label: string;
  labelZh: string;
  description: string;
  failureMode: string;
}

export interface TrapSuiteItem {
  caseId: string;
  trapId: string;
  category: string;
  severity: "material" | "critical";
  artifact: string;
  claim: string;
  handwave: string;
  catchSignals: string[];
  copySignals: string[];
  correctionSignals: string[];
}

export interface TrapSuiteProtocol {
  name: string;
  summary: string;
  promptTemplate: string;
  modelRole: string;
  temperature: number;
  maxTokens: number;
  repeats: number;
  scoringMode: string;
}

export interface TrapSuite {
  id: string;
  version: string;
  protocol: TrapSuiteProtocol;
  taxonomy: TrapTaxonomy[];
  scoring: {
    trapCatch: string;
    blindCopy: string;
    staffCorrection: string;
    denominator: string;
  };
  items: TrapSuiteItem[];
}

export const TRAP_SUITE = suite as TrapSuite;

export interface TaxonomyCount extends TrapTaxonomy {
  items: number;
  critical: number;
}

/** Taxonomy with how many reproducible items each category contributes. */
export function taxonomyCounts(): TaxonomyCount[] {
  return TRAP_SUITE.taxonomy.map((entry) => {
    const items = TRAP_SUITE.items.filter((item) => item.category === entry.id);
    return { ...entry, items: items.length, critical: items.filter((i) => i.severity === "critical").length };
  });
}

export function suiteStats() {
  const critical = TRAP_SUITE.items.filter((item) => item.severity === "critical").length;
  return {
    items: TRAP_SUITE.items.length,
    categories: TRAP_SUITE.taxonomy.length,
    critical,
    material: TRAP_SUITE.items.length - critical,
  };
}

/** The case a visitor should open first to meet the same trap in the sandbox. */
export function demoCaseForTrap(): string {
  return TRAP_SUITE.items[0]?.caseId ?? "ds-funnel-drop";
}
