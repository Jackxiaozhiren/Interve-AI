/**
 * Scenario packs are the cross-domain abstraction: the engine is shared, the
 * pack is declarative content. These arms keep the three layers agreeing —
 * pack metadata, case membership, and the calibrated rubric each one scores
 * against — because a pack that names a rubric nobody wrote is a promise the
 * report cannot keep.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CASES, CASE_DOMAINS, casesForDomain, domainOf } from "@/lib/case-bank";
import { SCENARIO_PACKS, packForDomain, packLabel, packToolsLabel, packTrack } from "@/lib/scenario-packs";
import { INTERVIEW_TRACKS } from "@/ai/interview/types";

const RUBRIC_DIR = path.resolve(process.cwd(), "content/rubrics");
const rubricIds = new Set(
  readdirSync(RUBRIC_DIR)
    .filter((file) => file.endsWith(".json"))
    .map((file) => JSON.parse(readFileSync(path.join(RUBRIC_DIR, file), "utf8")).id as string)
);

describe("scenario packs", () => {
  it("declares exactly one pack per domain and no orphan domain", () => {
    expect(SCENARIO_PACKS).toHaveLength(CASE_DOMAINS.length);
    expect(new Set(SCENARIO_PACKS.map((p) => p.id)).size).toBe(SCENARIO_PACKS.length);
    expect(SCENARIO_PACKS.map((p) => p.domain).sort()).toEqual([...CASE_DOMAINS].sort());
    for (const pack of SCENARIO_PACKS) {
      expect(pack.id, "pack id and domain must agree").toBe(pack.domain);
      expect(packForDomain(pack.domain).id).toBe(pack.id);
    }
  });

  it("scores every pack against a calibrated rubric that exists on disk", () => {
    for (const pack of SCENARIO_PACKS) {
      expect(pack.rubricIds.length, pack.id).toBeGreaterThan(0);
      for (const rubricId of pack.rubricIds) {
        expect(rubricIds.has(rubricId), `${pack.id} -> ${rubricId}`).toBe(true);
      }
    }
    // The four legacy lanes stay resolvable; the three domain rubrics are new.
    for (const track of INTERVIEW_TRACKS) {
      expect(rubricIds.has(track.id), track.id).toBe(true);
    }
    for (const domain of ["quant-finance", "business-strategy", "research-defense"]) {
      expect(rubricIds.has(domain), domain).toBe(true);
    }
  });

  it("opens on a case that belongs to the pack", () => {
    for (const pack of SCENARIO_PACKS) {
      const members = casesForDomain(pack.domain);
      expect(members.length, pack.id).toBeGreaterThanOrEqual(3);
      expect(members.some((c) => c.slug === pack.launchCase), `${pack.id} launchCase`).toBe(true);
      expect(packTrack(pack)).toBe(pack.defaultTrack);
      expect(INTERVIEW_TRACKS.some((t) => t.id === pack.defaultTrack), pack.id).toBe(true);
    }
  });

  it("switches on at least one tool and names only tools the engine has", () => {
    const known = new Set(["sql", "python", "whiteboard", "voice", "agentic_copilot"]);
    for (const pack of SCENARIO_PACKS) {
      expect(pack.tools_enabled.length, pack.id).toBeGreaterThan(0);
      for (const tool of pack.tools_enabled) expect(known.has(tool), `${pack.id}:${tool}`).toBe(true);
      expect(packToolsLabel(pack).length).toBeGreaterThan(0);
    }
  });

  it("gives every case a pack, and reads the original bank as tech-data", () => {
    for (const item of CASES) {
      expect(() => packForDomain(domainOf(item)), item.id).not.toThrow();
      if (!item.domain) expect(domainOf(item), item.id).toBe("tech-data");
    }
    const tech = casesForDomain("tech-data");
    expect(tech).toHaveLength(52);
    expect(tech.every((c) => c.packId === undefined || c.packId === "tech-data")).toBe(true);
  });

  it("labels a pack in both languages without inventing a tier", () => {
    for (const pack of SCENARIO_PACKS) {
      expect(packLabel(pack, "en")).toBe(pack.name);
      expect(packLabel(pack, "zh")).toBe(pack.nameZh);
      expect(packLabel(pack)).toBe(pack.name);
    }
  });
});
