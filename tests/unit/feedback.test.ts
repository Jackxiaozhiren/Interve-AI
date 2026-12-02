/**
 * V3 Phase 2: the feedback lane stays small in all three places that define
 * it — the Zod route contract, the collector UI constants, and the SQL CHECK.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  FeedbackSchema,
  FRICTION_TAGS,
  MAX_FEEDBACK_COMMENT_CHARS,
} from "@/lib/feedback";

const route = readFileSync("src/app/api/feedback/route.ts", "utf8");
const migration = readFileSync("supabase/migrations/012_beta_feedback.sql", "utf8");

describe("feedback payload contract", () => {
  it("accepts the three bounded fields", () => {
    expect(
      FeedbackSchema.safeParse({ rating: 4, friction_tag: "追问太浅", comment: "多一点量化追问" }).success
    ).toBe(true);
    expect(FeedbackSchema.safeParse({ rating: 5, friction_tag: "体验很棒" }).success).toBe(true);
  });

  it("rejects a rating outside the anchors, a non-integer, an unknown tag and an overlong comment", () => {
    for (const bad of [
      { rating: 0, friction_tag: "体验很棒" },
      { rating: 6, friction_tag: "体验很棒" },
      { rating: 2.5, friction_tag: "体验很棒" },
      { rating: 3, friction_tag: "编造的标签" },
      { rating: 3, friction_tag: "评分不准", comment: "x".repeat(MAX_FEEDBACK_COMMENT_CHARS + 1) },
    ]) {
      expect(FeedbackSchema.safeParse(bad).success, JSON.stringify(bad).slice(0, 80)).toBe(false);
    }
  });

  it("keeps the SQL CHECK in step with the tag vocabulary and comment ceiling", () => {
    for (const tag of FRICTION_TAGS) expect(migration).toContain(`'${tag}'`);
    expect(migration).toContain(`char_length(comment) <= ${MAX_FEEDBACK_COMMENT_CHARS}`);
    expect(migration).toContain("rating BETWEEN 1 AND 5");
  });
});

describe("feedback route hardening", () => {
  it("is keyless, rate-limited, size-capped and graceful without a store", () => {
    expect(route).toContain("requireSession: false");
    expect(route).toContain("maxBytes: 8 * 1024");
    expect(route).toMatch(/rateLimit:\s*\{\s*limit:\s*10,\s*windowMs:\s*60_000\s*\}/);
    expect(route).toContain("APP_MODE !== \"cloud\"");
    expect(route).toContain("supabase_unavailable");
  });

  it("never offers a SELECT policy or grant on the feedback table", () => {
    expect(migration).toContain("CREATE POLICY \"beta_feedback_insert\"");
    expect(migration).toContain("FOR INSERT TO anon, authenticated");
    expect(migration).not.toMatch(/FOR\s+SELECT/i);
    expect(migration).toContain("GRANT INSERT ON public.beta_feedback TO anon, authenticated");
  });
});
