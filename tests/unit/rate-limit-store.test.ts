/**
 * The pacing store: what a 429 means when the counter is shared.
 *
 * The in-memory case is the easy half. The half that needs tests is the Upstash
 * path, because it can fail in ways the Map cannot — non-2xx, a Redis `error`
 * entry, a non-numeric counter — and the contract says none of those may become
 * a 500 or an open gate. A fake `fetch` is enough to pin that: the store's only
 * observable behaviour is the counter it reads back and the decision it derives.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  InMemoryBudgetStore,
  UpstashRedisBudgetStore,
  consumeBudget,
  resetBudgetStoreForTests,
  resolveBudgetStore,
} from "@/lib/rate-limit-store";
import { resetRateLimits } from "@/lib/api/rate-limit";

const rule = { limit: 3, windowMs: 60_000 };

afterEach(() => {
  resetRateLimits();
  resetBudgetStoreForTests();
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  vi.unstubAllGlobals();
});

describe("the in-memory store is the 1.x limiter, unchanged", () => {
  it("allows up to the limit, then refuses with a retry hint", async () => {
    const store = new InMemoryBudgetStore();
    const decisions = [];
    for (let i = 0; i < 4; i++) decisions.push(await store.hit("route", "1.2.3.4", rule, 1_000 + i));
    expect(decisions.map((d) => d.allowed)).toEqual([true, true, true, false]);
    expect(decisions[3].remaining).toBe(0);
    expect(decisions[3].retryAfterMs).toBeGreaterThan(0);
  });

  it("keeps callers apart and resets after the window", async () => {
    const store = new InMemoryBudgetStore();
    for (let i = 0; i < 3; i++) await store.hit("route", "a", rule, 0);
    expect((await store.hit("route", "b", rule, 0)).allowed).toBe(true);
    expect((await store.hit("route", "a", rule, 60_001)).allowed).toBe(true);
  });
});

describe("the Upstash store counts one shared key per route+caller", () => {
  const reply = (payload: unknown, status = 200) =>
    new Response(typeof payload === "string" ? payload : JSON.stringify(payload), { status });

  it("increments, reads the remaining TTL, and starts the window on the first hit", async () => {
    const calls: { url: string; body: unknown }[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), body: JSON.parse(String(init?.body)) });
      if (calls.length === 1) return reply([{ result: 1 }, { result: -1 }]);
      return reply([{ result: 1 }]);
    }) as unknown as typeof fetch;

    const store = new UpstashRedisBudgetStore("https://redis.example", "tok", fetchImpl);
    const decision = await store.hit("analyze", "1.2.3.4", rule);

    expect(calls[0].url).toBe("https://redis.example/pipeline");
    expect(calls[0].body).toEqual([
      ["INCR", "interve:rl:analyze:1.2.3.4"],
      ["PTTL", "interve:rl:analyze:1.2.3.4"],
    ]);
    expect(calls[1].body).toEqual([["PEXPIRE", "interve:rl:analyze:1.2.3.4", 60_000]]);
    expect(decision).toEqual({ allowed: true, remaining: 2, resetMs: 60_000, retryAfterMs: 0 });
  });

  it("refuses the fourth hit and reports the TTL as the retry hint", async () => {
    const fetchImpl = (async (url: string) => {
      if (String(url).endsWith("/pipeline")) return reply([{ result: 4 }, { result: 25_000 }]);
      return reply([{ result: 1 }]);
    }) as unknown as typeof fetch;
    const decision = await new UpstashRedisBudgetStore("https://redis.example", "tok", fetchImpl).hit(
      "analyze",
      "ip",
      rule
    );
    expect(decision.allowed).toBe(false);
    expect(decision.retryAfterMs).toBe(25_000);
    expect(decision.resetMs).toBe(25_000);
  });

  it("throws on a non-2xx, a Redis error entry, and a non-numeric count", async () => {
    const store = (impl: typeof fetch) => new UpstashRedisBudgetStore("https://redis.example", "tok", impl);
    await expect(store((async () => reply("nope", 500)) as unknown as typeof fetch).hit("r", "k", rule)).rejects.toThrow();
    await expect(
      store((async () => reply([{ result: 1 }, { error: "WRONGTYPE" }])) as unknown as typeof fetch).hit("r", "k", rule)
    ).rejects.toThrow();
    await expect(
      store((async () => reply([{ result: "abc" }, { result: 10 }])) as unknown as typeof fetch).hit("r", "k", rule)
    ).rejects.toThrow();
  });
});

describe("a broken store degrades to the local counter, never to a 500", () => {
  it("reports degraded=true and still enforces the rule locally", async () => {
    const broken = {
      kind: "upstash" as const,
      async hit() {
        throw new Error("redis down");
      },
      async reset() {},
    };
    const outcomes = [];
    for (let i = 0; i < 4; i++) {
      outcomes.push(await consumeBudget("route", "ip", rule, { store: broken, now: 1_000 }));
    }
    expect(outcomes.every((o) => o.degraded)).toBe(true);
    expect(outcomes.map((o) => o.decision.allowed)).toEqual([true, true, true, false]);
  });

  it("selects Upstash only when both names are configured", () => {
    expect(resolveBudgetStore().kind).toBe("memory");
    process.env.UPSTASH_REDIS_REST_URL = "https://redis.example";
    resetBudgetStoreForTests();
    expect(resolveBudgetStore().kind).toBe("memory");
    process.env.UPSTASH_REDIS_REST_TOKEN = "tok";
    resetBudgetStoreForTests();
    expect(resolveBudgetStore().kind).toBe("upstash");
  });
});
