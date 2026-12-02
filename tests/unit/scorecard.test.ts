import { describe, expect, it } from "vitest";
import {
  decodeScorecard,
  encodeScorecard,
  sanitizeScorecard,
  scorecardShareUrl,
  type ScorecardData,
} from "@/lib/scorecard";

const base: ScorecardData = {
  v: 1,
  track: "ds-strategy",
  trackZh: "数据科学与策略",
  score: 64,
  readiness: "developing",
  dimensions: [
    { id: "grain", name: "统计粒度", score100: 60 },
    { id: "metric", name: "指标设计", score100: 80 },
  ],
  highlight: "I used COUNT(DISTINCT session_id) as the denominator.",
  risk: "The retry bug was not quantified.",
};

describe("privacy-bounded scorecard", () => {
  it("round-trips a share token without a database row", () => {
    const token = encodeScorecard(base);
    expect(decodeScorecard(token)).toEqual(base);
    expect(scorecardShareUrl("https://example.com", token)).toBe(`https://example.com/share/${token}`);
  });

  it("redacts emails, phone numbers, URLs and long digit runs", () => {
    const safe = sanitizeScorecard({
      ...base,
      highlight: "Contact me at jackson@example.com or 13800138000, see https://example.com/x order 12345678",
    });
    expect(safe?.highlight).not.toMatch(/example\.com|13800138000|12345678/);
  });

  it("drops unknown keys instead of encoding them", () => {
    const token = encodeScorecard({ ...base, resume: "private full text" } as ScorecardData & { resume: string });
    expect(JSON.stringify(decodeScorecard(token))).not.toContain("resume");
    expect(token.length).toBeLessThan(2000);
  });

  it("rejects malformed and empty tokens", () => {
    expect(decodeScorecard("not-a-token")).toBeNull();
    expect(decodeScorecard("")).toBeNull();
    expect(sanitizeScorecard({ dimensions: [] })).toBeNull();
  });
});
