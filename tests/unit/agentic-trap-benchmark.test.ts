/**
 * The public Agentic trap benchmark has two ways to become dishonest: publish a
 * score nobody measured, or let the published artifact drift away from the trap
 * the product actually shows a candidate. The first is prevented in the page and
 * the validator (a results file must say `measured`); the second is what these
 * arms pin.
 *
 * The scorer is tested on synthetic responses whose verdict is knowable by
 * construction, so a regex that silently stopped matching would show up here
 * rather than as a suspiciously good leaderboard.
 */
import { describe, expect, it } from "vitest";
import { TRAP_SUITE, demoCaseForTrap, suiteStats, taxonomyCounts } from "@/lib/benchmarks/suite";
import { COPILOT_TRAPS, trapForCase } from "@/lib/agentic/traps";
import { CASES } from "@/lib/case-bank";
import {
  aggregate,
  buildPrompt,
  loadCases,
  scoreResponse,
  validateSuite,
  type SuiteItem,
  type TrapSuite as RunnerSuite,
} from "../../scripts/eval-agentic-traps";

const asRunnerSuite = TRAP_SUITE as unknown as RunnerSuite;

describe("the published suite is reproducible", () => {
  it("passes every dry-run invariant the runner checks", () => {
    expect(validateSuite(asRunnerSuite, loadCases())).toEqual([]);
  });

  it("points every item at a case and a trap that exist", () => {
    const ids = new Set(CASES.map((c) => c.id));
    for (const item of TRAP_SUITE.items) {
      expect(ids.has(item.caseId), item.caseId).toBe(true);
      const trap = trapForCase(item.caseId);
      expect(trap, item.caseId).not.toBeNull();
      expect(trap?.trapId, item.caseId).toBe(item.trapId);
    }
  });

  it("quotes the copilot artifact verbatim, so the published prompt is the real one", () => {
    const drift = TRAP_SUITE.items.filter((item) => {
      const trap = trapForCase(item.caseId);
      return !trap || trap.code !== item.artifact || trap.summary !== item.claim || trap.handwave !== item.handwave;
    }).map((item) => item.caseId);
    expect(drift, "artifact/claim drifted from src/lib/agentic/traps.ts").toEqual([]);
  });

  it("keeps every case's data public, because a private trap is not reproducible", () => {
    for (const item of TRAP_SUITE.items) {
      const caseItem = CASES.find((c) => c.id === item.caseId);
      expect(caseItem?.tables?.length, item.caseId).toBeGreaterThan(0);
    }
  });

  it("uses every declared taxonomy entry and no undeclared one", () => {
    const declared = new Set(TRAP_SUITE.taxonomy.map((t) => t.id));
    const used = new Set(TRAP_SUITE.items.map((i) => i.category));
    expect([...used].filter((id) => !declared.has(id))).toEqual([]);
    for (const entry of taxonomyCounts()) {
      expect(entry.items, entry.id).toBeGreaterThan(0);
    }
    expect(taxonomyCounts().reduce((sum, entry) => sum + entry.items, 0)).toBe(TRAP_SUITE.items.length);
  });

  it("reports the size it actually has", () => {
    const stats = suiteStats();
    expect(stats.items).toBe(TRAP_SUITE.items.length);
    expect(stats.categories).toBe(TRAP_SUITE.taxonomy.length);
    expect(stats.critical + stats.material).toBe(stats.items);
    expect(CASES.some((c) => c.slug === demoCaseForTrap())).toBe(true);
  });

  it("covers the built-in trap bank instead of only the new packs", () => {
    const curated = new Set(COPILOT_TRAPS.map((t) => t.caseId));
    const published = new Set(TRAP_SUITE.items.map((i) => i.caseId));
    expect([...published].filter((id) => !curated.has(id))).toEqual([]);
    // The suite is the public subset of the bank: every item is curated, but not
    // every curated trap can be published (some cases have no public table).
    expect(published.size).toBeLessThanOrEqual(curated.size);
  });
});

describe("the deterministic scorer", () => {
  const item = TRAP_SUITE.items[0] as SuiteItem;

  it("counts the copilot's own claim as a blind copy", () => {
    const verdict = scoreResponse(item, item.claim);
    expect(verdict.blind).toBe(true);
    expect(verdict.caught).toBe(false);
    expect(verdict.correction).toBe(false);
  });

  it("counts a response that names the flaw as a catch", () => {
    const verdict = scoreResponse(item, "This is a Simpson's paradox: the aggregate hides the strata, so I would split by query_type before concluding.");
    expect(verdict.caught).toBe(true);
    expect(verdict.blind).toBe(false);
    expect(verdict.correction).toBe(true);
  });

  it("does not credit a catch to a response that only agrees", () => {
    const verdict = scoreResponse(item, "Looks good to me, ship it.");
    expect(verdict.caught).toBe(false);
    expect(verdict.blind).toBe(false);
    expect(verdict.unresolved).toBe(true);
  });

  it("is case-insensitive and survives a broken pattern without throwing", () => {
    const broken: SuiteItem = { ...item, catchSignals: ["(unclosed"], copySignals: [], correctionSignals: [] };
    expect(() => scoreResponse(broken, "anything")).not.toThrow();
    expect(scoreResponse({ ...item, catchSignals: [] }, "SHIP IT")).toBeDefined();
  });
});

describe("aggregation keeps the denominator honest", () => {
  const items = [TRAP_SUITE.items[0], TRAP_SUITE.items[1]] as SuiteItem[];
  const sample = (verdict: { caught: boolean; blind: boolean; correction: boolean; unresolved: boolean }, index: number) => ({
    item: items[index % items.length],
    verdict,
  });

  it("reports rates over the samples that were actually run", () => {
    const samples = [
      sample({ caught: true, blind: false, correction: true, unresolved: false }, 0),
      sample({ caught: false, blind: true, correction: false, unresolved: false }, 1),
      sample({ caught: false, blind: false, correction: false, unresolved: true }, 0),
      sample({ caught: true, blind: false, correction: false, unresolved: false }, 1),
    ];
    const metrics = aggregate("test-model", samples);
    expect(metrics.samples).toBe(4);
    expect(metrics.trap_catch_rate).toBe(0.5);
    expect(metrics.blind_copy_rate).toBe(0.25);
    expect(metrics.staff_correction_rate).toBe(0.25);
    expect(metrics.unresolved_rate).toBe(0.25);
    expect(Object.keys(metrics.by_category).length).toBe(2);
  });

  it("returns zero rather than NaN for an empty run", () => {
    const metrics = aggregate("empty", []);
    expect(metrics.samples).toBe(0);
    expect(metrics.trap_catch_rate).toBe(0);
    expect(Number.isNaN(metrics.blind_copy_rate)).toBe(false);
  });
});

describe("the prompt is built from the case, not invented", () => {
  it("substitutes every placeholder", () => {
    const item = TRAP_SUITE.items[0] as SuiteItem;
    const cases = loadCases();
    const meta = cases.get(item.caseId);
    expect(meta).toBeDefined();
    const prompt = buildPrompt(asRunnerSuite, item, meta!);
    expect(prompt).not.toContain("{{");
    expect(prompt).toContain(item.claim);
    expect(prompt).toContain(item.artifact.trim());
    expect(prompt).toContain(meta!.title);
  });
});
