import { beforeEach, describe, expect, it } from "vitest";
import { checkSessionBudget, estimateTokens, resetSessionBudgets } from "@/lib/api/session-budget";

describe("per-session cost fuse", () => {
  beforeEach(() => resetSessionBudgets());

  it("counts turns and reports the remaining allowance", () => {
    const first = checkSessionBudget("chat", "s1", { maxTurns: 2 }, 10, 1000);
    const second = checkSessionBudget("chat", "s1", { maxTurns: 2 }, 10, 2000);
    const third = checkSessionBudget("chat", "s1", { maxTurns: 2 }, 10, 3000);
    expect(first.allowed && second.allowed).toBe(true);
    expect(first.remainingTurns).toBe(1);
    expect(third.allowed).toBe(false);
    expect(third.reason).toBe("turn_limit");
  });

  it("enforces the token ceiling independently of the turn ceiling", () => {
    const first = checkSessionBudget("eval", "s2", { maxTokens: 100, maxTurns: 10 }, 60, 0);
    const second = checkSessionBudget("eval", "s2", { maxTokens: 100, maxTurns: 10 }, 60, 1);
    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(false);
    expect(second.reason).toBe("token_limit");
  });

  it("uses a rolling window and keeps sessions isolated", () => {
    const expired = checkSessionBudget("chat", "s3", { maxTurns: 1, windowMs: 1000 }, 1, 1000);
    const renewed = checkSessionBudget("chat", "s3", { maxTurns: 1, windowMs: 1000 }, 1, 3000);
    expect(expired.allowed).toBe(true);
    expect(renewed.allowed).toBe(true);
    expect(checkSessionBudget("chat", "s4", { maxTurns: 1 }, 1, 0).allowed).toBe(true);
  });

  it("estimates tokens without a model call", () => {
    expect(estimateTokens("abcd")).toBe(1);
    expect(estimateTokens({ a: "abcde" })).toBeGreaterThan(0);
  });
});
