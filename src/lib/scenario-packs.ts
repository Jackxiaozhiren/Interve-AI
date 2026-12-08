/**
 * Scenario packs: the declarative layer that turns the engine into a
 * cross-domain platform.
 *
 * The engine itself is domain-agnostic — a browser DuckDB-Wasm / Pyodide
 * sandbox, a whiteboard, voice, Agentic Copilot traps and an evidence rubric.
 * A pack is the only thing a contributor writes to add a new field of
 * practice: which tools to enable, which rubric scores it, and which case to
 * open first.
 *
 * Metadata lives in `content/packs/*.json` and is validated by
 * `npm run content:validate`; this module is the typed, tree-shakeable view.
 * It deliberately does not import `CASES` — counts and case membership are
 * resolved by the case bank, so there is exactly one owner for each.
 */
import type { InterviewTrack } from "@/ai/interview/types";
import type { CaseDomain } from "@/lib/case-bank";
import techData from "../../content/packs/tech-data.json";
import quantFinance from "../../content/packs/quant-finance.json";
import businessStrategy from "../../content/packs/business-strategy.json";
import researchDefense from "../../content/packs/research-defense.json";

/** Practice areas a pack can switch on. Mirrors the schema enum. */
export type ScenarioTool = "sql" | "python" | "whiteboard" | "voice" | "agentic_copilot";

export interface ScenarioPack {
  id: string;
  version: string;
  domain: CaseDomain;
  name: string;
  nameZh: string;
  tagline: string;
  description: string;
  tools_enabled: ScenarioTool[];
  rubricIds: string[];
  defaultTrack: InterviewTrack["id"];
  launchCase: string;
  outcomes?: string[];
}

export const SCENARIO_PACKS: ScenarioPack[] = [
  techData,
  quantFinance,
  businessStrategy,
  researchDefense,
] as ScenarioPack[];

const BY_DOMAIN = new Map<CaseDomain, ScenarioPack>(
  SCENARIO_PACKS.map((pack) => [pack.domain, pack])
);

export function packForDomain(domain: CaseDomain): ScenarioPack {
  const pack = BY_DOMAIN.get(domain);
  if (!pack) throw new Error(`No scenario pack for domain ${domain}`);
  return pack;
}

/** Short label used in filters and cards; falls back to the English name. */
export function packLabel(pack: ScenarioPack, locale: "en" | "zh" = "en"): string {
  return locale === "zh" ? pack.nameZh : pack.name;
}

/** Human-readable tool list, so a card cannot claim a sandbox the pack lacks. */
export function packToolsLabel(pack: ScenarioPack): string {
  const labels: Record<ScenarioTool, string> = {
    sql: "SQL",
    python: "Python",
    whiteboard: "Whiteboard",
    voice: "Voice",
    agentic_copilot: "Agentic Copilot",
  };
  return pack.tools_enabled.map((tool) => labels[tool]).join(" · ");
}

/** Domain that the interview room should open when a pack is chosen. */
export function packTrack(pack: ScenarioPack): InterviewTrack["id"] {
  return pack.defaultTrack;
}
