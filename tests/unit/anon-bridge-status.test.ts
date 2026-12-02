/**
 * The anon bridge: keep the claim and the evidence at the same strength.
 *
 * `docs/SECURITY.md` said migration 006 "closed the anon-readable content
 * tables" while `006_close_anon_bridge_content_tables.sql`'s own header called
 * itself a draft. For six weeks no path in the repo could settle it — the
 * publishable key reads through PostgREST, which applies RLS but never reports
 * it — and the probe that could be run was self-ambiguous: anon reads return 0
 * rows on all seven tables, which is
 * what a closed bridge looks like *and* what a database with no ownerless rows
 * looks like.
 *
 * So this gate does two things rather than pretending to do one. It pins the
 * expected policy set by computing it from the migrations (prose is not the
 * source of truth), and it refuses to let the documentation claim more than
 * `docs/audit/anon-bridge-evidence.json` proves. When someone pastes the
 * `pg_policies` dump from `scripts/sql/verify-anon-bridge.sql` into that file and
 * flips its status, the same test becomes the check that closes the item — set
 * equality against the derived policy list, not a sentence saying it worked.
 */
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  LEGACY_BRIDGE_POLICIES,
  anonBridgeTables,
  classifyBridge,
  derivePolicyState,
  isAnonBridge,
  policyKey,
} from "../../scripts/derive-policy-state.mjs";

const REPO = resolve(__dirname, "../..");
const EVIDENCE = "docs/audit/anon-bridge-evidence.json";
const DOC = "docs/SECURITY.md";
const FILE_006 = "006_close_anon_bridge_content_tables.sql";

/** The five tables 006 closes, and the two it keeps bridged on purpose. */
const CLOSED_TABLES = ["interviews", "evaluations", "practice_sessions", "assessments", "orama_index"];
const BRIDGE_TABLES = ["telemetry", "achievements"];

const migrationDir = "supabase/migrations";
const migrationFiles = readdirSync(resolve(REPO, migrationDir))
  .filter((f) => f.endsWith(".sql"))
  .sort();
const state = derivePolicyState(
  migrationFiles.map((f) => ({ name: f, sql: readFileSync(resolve(REPO, migrationDir, f), "utf8") }))
);
const bridge = classifyBridge(state, CLOSED_TABLES, BRIDGE_TABLES);

const evidence = JSON.parse(readFileSync(resolve(REPO, EVIDENCE), "utf8")) as {
  status: string;
  recheckBy: string | null;
  recheckOn?: string | null;
  projectRef: string;
  _readerWarning?: string;
  pgPolicies: {
    collectedAt: string | null;
    rows: { table: string; policy: string; roles?: string; cmd?: string; qual?: string }[];
  };
  anonProbe: { measuredAt: string; tables: Record<string, { http: number; rows: number }> };
};

const doc = readFileSync(resolve(REPO, DOC), "utf8");

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

describe("the expected policy set is derived, not quoted", () => {
  it("reads every migration it claims to (instrument sanity)", () => {
    expect(migrationFiles.length, "no migrations found — the derivation would be vacuous").toBeGreaterThanOrEqual(7);
    expect(state.tables.size).toBeGreaterThanOrEqual(7);
  });

  it("follows every policy statement in the migrations", () => {
    // The derivation refuses to guess: a policy in a shape it cannot parse is
    // reported, and a non-empty list means the expected set below is a subset of
    // reality rather than reality.
    expect(state.unparsed, `unparsed policy statements: ${state.unparsed.join(" | ")}`).toEqual([]);
  });

  it("lands on the arithmetic 003 defines, which is not this project's shape", () => {
    // 7 tables x 4 per-operation owner policies + 2 bridge tables x 4 legacy
    // policies, all of it derived from the migration files rather than quoted.
    // These 20 content-table names are what step 1 of 006 carries; the arm at the
    // bottom of this file holds the deployed grant count, which is a different
    // number and the one the migration's SCOPE line has to state.
    //
    // +2 since 2026-11-13: migration 008 adds a SELECT and an INSERT policy for
    // `report_shares` (owner-only, with check on the interview's owner). They are
    // deliberately NOT 003-shaped — a share needs exactly those two verbs, and an
    // UPDATE policy would let a client edit an open counter it must not control.
    // +1 since 2026-11-30: migration 010 adds an owner-only SELECT policy on
    // `user_entitlements`. It is not a bridge policy and grants anon nothing.
    // +1 since 2026-12-02: migration 012 adds an INSERT-only policy on
    // `beta_feedback`. It grants anon a write, never a read, and carries no
    // `user_id IS NULL` qualifier — so it is not an anon bridge either.
    expect(state.policies.size).toBe(40);
    expect(bridge.closed.filter((b) => b.present)).toEqual([]);
    expect(bridge.closed.length).toBe(20);
    expect(bridge.open.filter((b) => b.present).length).toBe(8);
    expect(new Set(bridge.open.map((b) => b.table))).toEqual(new Set(BRIDGE_TABLES));
  });

  it("never leaves a content table readable by anon in the derived set", () => {
    const leaked = CLOSED_TABLES.filter((t) =>
      LEGACY_BRIDGE_POLICIES.some((p) => state.policies.has(policyKey(t, p)))
    );
    expect(leaked).toEqual([]);
  });
});

describe("the documentation cannot outpace the evidence", () => {
  it("carries the marker the evidence state requires", () => {
    // Three states, because two were not enough: a dump can settle the question
    // and the answer can be "the hole is still open". Forcing that into
    // `unproven` would let the document imply ignorance where the repo holds
    // evidence.
    const marker = /anon-bridge:\s*`?(unproven|proven|open)`?/.exec(doc);
    expect(marker, `${DOC} carries no anon-bridge: status`).not.toBeNull();
    const expected =
      evidence.status === "PROVEN" ? "proven" : evidence.pgPolicies.rows.length > 0 ? "open" : "unproven";
    expect(marker![1], `evidence says ${evidence.status}, doc says ${marker![1]}`).toBe(expected);
  });

  it("keeps the digits the artifact tells its readers equal to its own rows", () => {
    // `docs/SECURITY.md` no longer copies the size of the dump: it points at this
    // file's reader warning instead, which is what makes the warning load-bearing
    // rather than decorative. A policy added to the catalog would otherwise leave
    // the sentence — and everyone it warns — describing a database that no longer
    // exists. Both directions are asserted, so a warning that quietly drops its
    // number fails too: the claim being policed is "a reader can trust this count".
    const warning = evidence._readerWarning ?? "";
    expect(warning, "_readerWarning is gone, and SECURITY.md now points at it").toBeTruthy();
    const measured: { label: string; shape: RegExp; value: number }[] = [
      { label: "policies", shape: /(\d+)\s+policies/, value: evidence.pgPolicies.rows.length },
      { label: "tables", shape: /(\d+)\s+tables/, value: new Set(evidence.pgPolicies.rows.map((r) => r.table)).size },
    ];
    for (const d of measured) {
      const stated = d.shape.exec(warning);
      expect(stated, `_readerWarning states no ${d.label} count`).not.toBeNull();
      expect(Number(stated![1]), `_readerWarning says ${stated![1]} ${d.label}, the dump holds ${d.value}`).toBe(d.value);
      // The same reader over a warning one off has to refuse it, or the equality
      // above only proves the number was typed correctly on the day it was written.
      const inflated = warning.replace(d.shape, (_m, n: string) => `${Number(n) + 1} ${d.label}`);
      const reread = d.shape.exec(inflated);
      expect(Number(reread![1]) === d.value, `a ${d.label} count one off still agreed with the dump`).toBe(false);
    }
  });

  it("says the kind of thing about 006 the evidence state allows", () => {
    const sentences = doc
      .split(/(?<=[.!?)])\s+|\n/)
      .map((s) => s.trim())
      .filter((s) => /\b006\b/.test(s));
    expect(sentences.length, "no sentence mentions 006 — the item vanished from the doc").toBeGreaterThan(0);

    if (evidence.status === "PENDING") {
      const unhedged = sentences.filter(
        (s) => !/unproven|PENDING|not applied|never applied|needs .*pg_policies|asserted by the migration files only/i.test(s)
      );
      expect(unhedged, `asserted as done while unproven: ${unhedged.join(" || ")}`).toEqual([]);
    } else if (evidence.status === "OPEN") {
      // A hedge is now the wrong shape of claim: the catalog has been read, and it
      // says the hole is there. "unproven" would understate a finding.
      const statesIt = sentences.filter((s) => /not applied|never applied|bridge is live|still open/i.test(s));
      expect(statesIt.length, "the dump shows the bridge live on the content tables; no 006 sentence says so").toBeGreaterThan(0);
    }
  });

  it("keeps a pending artifact genuinely empty rather than half-filled", () => {
    if (evidence.status !== "PENDING") return;
    expect(evidence.pgPolicies.rows, "rows collected but status still PENDING").toEqual([]);
    expect(evidence.pgPolicies.collectedAt).toBeNull();
    expect(evidence.recheckBy).toBeNull();
  });

  it("records the probe over every content table, not a convenient subset", () => {
    const probed = Object.keys(evidence.anonProbe.tables).sort();
    const expected = [...CLOSED_TABLES, ...BRIDGE_TABLES].sort();
    expect(probed).toEqual(expected);
    expect(ISO_DATE.test(evidence.anonProbe.measuredAt), evidence.anonProbe.measuredAt).toBe(true);
    // The probe is only worth recording because it is ambiguous. If a future run
    // returns rows, that is a live leak and the gate must say so plainly.
    const leaking = probed.filter((t) => evidence.anonProbe.tables[t]!.rows > 0);
    expect(leaking, `anon can read ownerless rows in ${leaking.join(", ")} — the bridge is open in production`).toEqual([]);
  });

  it("holds the live dump the checks below read", () => {
    // Collected 2026-10-12 by the read-only SELECT in scripts/sql/verify-anon-bridge.sql.
    // This arm exists so the comparison after it cannot go vacuous: the guard used
    // to gate the whole comparison on `status === "PROVEN"`, so a dump recorded
    // under any other label was read by nothing and the suite stayed green on the
    // strongest evidence the repo owns.
    expect(evidence.pgPolicies.rows.length, "no dump in the artifact — the comparison below checks nothing").toBeGreaterThan(0);
    expect(ISO_DATE.test(evidence.pgPolicies.collectedAt ?? ""), "collectedAt must be a date").toBe(true);
  });

  it("evaluates the dump it holds, whatever label the artifact carries", () => {
    const bridged = anonBridgeTables(evidence.pgPolicies.rows, CLOSED_TABLES);
    if (bridged.length > 0) {
      expect(evidence.status, `the catalog still bridges ${bridged.join(", ")} but the artifact says ${evidence.status}`).toBe("OPEN");
      expect(evidence.recheckBy, "an open finding with no re-check condition is a known hole nobody owns").toBeTruthy();
    } else {
      // Closed. What is worth asserting is not "the catalog now equals the
      // arithmetic in 003" — it never did on this project, and that mismatch is
      // the very finding that made every check in this file key on grants rather
      // than names (2026-10-12). It is that the lock survived removing the
      // shortcut: all seven tables are still in the catalog, each still carries
      // its owner policy, no surviving policy is open to anon except the two the
      // migration says it keeps, and the re-check is a date rather than a hope.
      expect(evidence.status, "the dump shows a closed bridge; the artifact must say PROVEN").toBe("PROVEN");
      const all = [...CLOSED_TABLES, ...BRIDGE_TABLES];
      expect([...new Set(evidence.pgPolicies.rows.map((r) => r.table))].sort(), "a table vanished from the catalog").toEqual([...all].sort());
      for (const table of all) {
        const owner = evidence.pgPolicies.rows.filter((r) => r.table === table && !isAnonBridge(r));
        expect(owner.length, `${table} lost its owner policy along with the bridge`).toBeGreaterThan(0);
        for (const r of owner) expect(r.roles ?? "", `${table}: a non-bridge policy is open to anon`).not.toMatch(/\banon\b/);
      }
      const stillAnon = evidence.pgPolicies.rows.filter(isAnonBridge).map((r) => r.table).sort();
      expect(stillAnon, "the anon surface left in the catalog is not the two tables 006 keeps bridged").toEqual([...BRIDGE_TABLES].sort());
      const due = new Date(evidence.recheckOn ?? "");
      expect(Number.isNaN(due.getTime()), `PROVEN needs a real re-check date, got ${JSON.stringify(evidence.recheckOn)}`).toBe(false);
      expect(due.getTime() > Date.now(), `the re-check dated ${evidence.recheckOn} has passed; re-run the SELECT before trusting PROVEN`).toBe(true);
    }
  });

  it("names the production project the proof came from", () => {
    expect(evidence.projectRef, "the artifact must say which project was inspected").toMatch(/^[a-z0-9]{15,25}$/);
  });

  it("detects the bridge by what it grants, not by the four names 003 used", () => {
    // The shape production actually has: one policy per table, FOR ALL TO anon,
    // USING (user_id IS NULL). Keyed on names, every check in this repo — the
    // deriver, classifyBridge, and 006's own DROP list — reported no bridge at all
    // on a catalog holding five on content tables.
    const row = { table: "interviews", policy: "Legacy anon unowned access", roles: "{anon}", cmd: "ALL", qual: "(user_id IS NULL)" };
    expect(isAnonBridge(row), "a cmd=ALL anon grant on ownerless rows is the same hole").toBe(true);
    // Self-inverting on purpose: if the name list is ever widened to cover this
    // shape, the predicate becomes the redundant copy and someone must decide
    // which one is the source of truth — rather than both drifting.
    expect(LEGACY_BRIDGE_POLICIES.includes(row.policy), "name list now overlaps the predicate; delete the weaker detector").toBe(false);
    expect(classifyBridge({ policies: new Map([[policyKey(row.table, row.policy), row.policy]]) }, CLOSED_TABLES, BRIDGE_TABLES).closed.filter((b) => b.present)).toEqual([]);
  });

  it("006 drops by predicate and refuses to succeed with the hole open", () => {
    const drop = state.predicateDrops.find((p: { file: string }) => p.file.startsWith("006_"));
    if (!drop) {
      throw new Error("006 no longer contains a predicate drop — a name list alone saw no bridge on the catalog this repo actually deploys to");
    }
    for (const table of CLOSED_TABLES) {
      expect(drop.predicate, `the drop predicate does not name ${table}`).toContain(`'${table}'`);
    }
    // The claim is "keys on the anon role", and it stays exactly that strict. The
    // spelling it accepts now has to include a left-operand cast, because
    // `pg_policies.roles` is name[]: the uncast form this file used to require is a
    // statement Postgres rejects (measured 42883 on the deployed project on
    // 2026-10-16), so a test demanding it was demanding an unrunnable migration.
    // `tests/unit/sql-catalog-predicates.test.ts` pins the cast's presence, so
    // widening the spelling here does not widen what is asserted overall.
    const keysOnAnon = /roles\s*(?:::\s*\w+(?:\[\s*\])?\s*)?@>\s*ARRAY\[\s*'anon'\s*\]/i;
    expect(drop.predicate, "the drop predicate must key on the anon role").toMatch(keysOnAnon);
    expect(drop.predicate, "and on the ownerless-row grant, not on a policy name").toMatch(/user_id IS NULL/i);
    expect(drop.residualPredicate, "006 must count what is left and raise, not assume").toMatch(keysOnAnon);
    for (const table of CLOSED_TABLES) {
      expect(drop.residualPredicate, `the residual check does not cover ${table}`).toContain(`'${table}'`);
    }
  });

  it("states 006's scope in deployed grants, with the digit derived from the dump", () => {
    // The header used to read "five tables x four operations = 20 policies
    // dropped" — arithmetic done on the names 003 defines, sitting five lines
    // below its own record that this project has one cmd=ALL grant per table. On
    // the deployed catalog that sentence describes twenty drops that match
    // nothing, and a reader acting on it would believe the hole was the four
    // names. So the number is no longer typed: it is re-derived from the dump.
    const grants = evidence.pgPolicies.rows.filter((r) => CLOSED_TABLES.includes(r.table) && isAnonBridge(r));
    const perTable: Record<string, number> = {};
    for (const g of grants) perTable[g.table] = (perTable[g.table] ?? 0) + 1;
    const multiples = Object.entries(perTable).filter(([, n]) => n > 1);
    // Both of the following are flip conditions, not confirmations: a catalog
    // carrying the four-operation names alongside the ALL grant, or one carrying
    // per-operation grants instead of the ALL shape, lands here and forces the
    // SCOPE sentence to be re-read rather than quietly re-typed.
    expect(multiples, `more than one anon grant on ${multiples.map(([t]) => t).join(", ")}`).toEqual([]);
    // The shape claim has to move when the grants it describes are gone: an
    // assertion over an empty list passes on nothing. Closed, the meaningful
    // version of the same question is about the bridge the migration keeps.
    if (grants.length > 0) {
      expect([...new Set(grants.map((g) => g.cmd))]).toEqual(["ALL"]);
    } else {
      const kept = evidence.pgPolicies.rows.filter((r) => BRIDGE_TABLES.includes(r.table) && isAnonBridge(r));
      expect(kept.length, "006 keeps exactly one anon grant on telemetry and one on achievements").toBe(BRIDGE_TABLES.length);
      expect([...new Set(kept.map((r) => r.cmd))], "the retained bridge changed shape").toEqual(["ALL"]);
    }

    const header = readFileSync(resolve(REPO, migrationDir, FILE_006), "utf8");
    const marker = /SCOPE: LIVE GRANTS ON THIS PROJECT: (\d+)/.exec(header);
    expect(marker, `${FILE_006} carries no measured grant count — the scope is prose again`).not.toBeNull();
    expect(Number(marker![1]), "the SCOPE line's grant count and the pg_policies dump disagree").toBe(grants.length);
  });
});
