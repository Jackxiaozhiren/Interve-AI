/**
 * Pluggable counter store behind the per-route rate limit (2.0 Phase 3).
 *
 * The 1.x limiter was a module-level `Map`: correct for `next start` and dev,
 * wrong on any serverless platform, because each instance owns its own map and a
 * caller's effective ceiling becomes "limit × instance count" — a number nobody
 * knows and nobody tests. This module makes the counter a store:
 *
 * - `UpstashRedisBudgetStore` when `UPSTASH_REDIS_REST_URL` and
 *   `UPSTASH_REDIS_REST_TOKEN` are set: one atomic counter per (route, caller),
 *   shared by every instance.
 * - `InMemoryBudgetStore` otherwise (local dev, self-hosted, open-source): the
 *   exact same semantics, single instance.
 *
 * Two rules the interface must keep, because the 429 contract depends on them:
 *
 * 1. **A store failure never turns into a 500.** A rate limiter is a guard, not
 *    a dependency; if Redis is unreachable the call falls back to the local
 *    counter and the request proceeds under that ceiling. Degrading to *stricter*
 *    is fine, degrading to *broken* is not.
 * 2. **The decision shape is identical across stores** (allowed/remaining/
 *    resetMs/retryAfterMs) so routes, headers and tests do not branch on which
 *    store is active.
 */
import { checkRateLimit, resetRateLimits, type RateLimitRule } from "@/lib/api/rate-limit";

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  resetMs: number;
  retryAfterMs: number;
}

export interface BudgetStore {
  readonly kind: "memory" | "upstash";
  /** Count one hit for (route, key) and report the decision. */
  hit(route: string, key: string, rule: RateLimitRule, now?: number): Promise<RateLimitDecision>;
  /** Test/maintenance hook: drop every counter. */
  reset(): Promise<void>;
}

/** The single-instance store. Reuses the limiter's Map so one behaviour has one implementation. */
export class InMemoryBudgetStore implements BudgetStore {
  readonly kind = "memory" as const;

  async hit(route: string, key: string, rule: RateLimitRule, now = Date.now()): Promise<RateLimitDecision> {
    return checkRateLimit(route, key, rule, now);
  }

  async reset(): Promise<void> {
    resetRateLimits();
  }
}

const UPSTASH_TIMEOUT_MS = 1_500;

interface UpstashReply {
  result?: unknown;
  error?: string;
}

/**
 * Upstash Redis REST, fixed window, one counter key per (route, caller).
 *
 * `INCR` and `PTTL` go in one pipeline so the window's remaining time is read
 * from the same round trip as the increment; the expiry is set only on the first
 * hit of a window (conditioning on the count, because `PEXPIRE ... NX` is not
 * available on every deployment this ships to). Anything unexpected — non-2xx,
 * `error` entries, a non-numeric count — throws, and the caller degrades.
 */
export class UpstashRedisBudgetStore implements BudgetStore {
  readonly kind = "upstash" as const;
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly fetchImpl: typeof fetch;

  constructor(url: string, token: string, fetchImpl: typeof fetch = fetch) {
    this.baseUrl = url.replace(/\/+$/, "");
    this.token = token;
    this.fetchImpl = fetchImpl;
  }

  private async pipeline(commands: (string | number)[][]): Promise<UpstashReply[]> {
    const res = await this.fetchImpl(`${this.baseUrl}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(UPSTASH_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`upstash ${res.status}`);
    // `.text()` + parse, not `.json()`: the pipeline reply is an array envelope
    // this module interprets itself, and the repo's client sweep reserves an
    // unguarded `.json()` for the shared reader.
    const raw = await res.text();
    let body: UpstashReply[];
    try {
      body = JSON.parse(raw) as UpstashReply[];
    } catch {
      throw new Error("upstash pipeline returned non-JSON");
    }
    if (!Array.isArray(body) || body.some((entry) => entry && typeof entry.error === "string")) {
      throw new Error("upstash pipeline error");
    }
    return body;
  }

  async hit(route: string, key: string, rule: RateLimitRule): Promise<RateLimitDecision> {
    const redisKey = `interve:rl:${route}:${encodeURIComponent(key)}`;
    const [incrReply, pttlReply] = await this.pipeline([
      ["INCR", redisKey],
      ["PTTL", redisKey],
    ]);
    const count = Number(incrReply?.result);
    if (!Number.isFinite(count)) throw new Error("upstash incr returned a non-numeric count");

    let ttl = Number(pttlReply?.result);
    if (count === 1 || !Number.isFinite(ttl) || ttl < 0) {
      // First hit of the window (or a key with no TTL): start the clock.
      await this.pipeline([["PEXPIRE", redisKey, rule.windowMs]]);
      ttl = rule.windowMs;
    }

    const resetMs = Math.max(0, ttl);
    if (count <= rule.limit) {
      return {
        allowed: true,
        remaining: Math.max(0, rule.limit - count),
        resetMs,
        retryAfterMs: 0,
      };
    }
    return { allowed: false, remaining: 0, resetMs, retryAfterMs: resetMs };
  }

  async reset(): Promise<void> {
    // Deliberately a no-op: flushing a shared production Redis from an app
    // process is not a maintenance primitive. Tests use a fresh store instance.
  }
}

const memoryStore = new InMemoryBudgetStore();

/**
 * The active store, resolved once per process from the environment.
 * `resetBudgetStoreForTests()` clears the cache so a test can flip env vars.
 */
let cached: BudgetStore | null = null;

export function resolveBudgetStore(): BudgetStore {
  if (cached) return cached;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  cached = url && token ? new UpstashRedisBudgetStore(url, token) : memoryStore;
  return cached;
}

export function resetBudgetStoreForTests(): void {
  cached = null;
}

/**
 * Count one hit against the active store, degrading to memory on failure.
 *
 * The degradation is logged through a returned flag rather than a console call,
 * so it is testable and so the caller decides whether to surface it.
 */
export async function consumeBudget(
  route: string,
  key: string,
  rule: RateLimitRule,
  options: { store?: BudgetStore; now?: number } = {}
): Promise<{ decision: RateLimitDecision; degraded: boolean }> {
  const store = options.store ?? resolveBudgetStore();
  if (store.kind === "memory") {
    return { decision: await store.hit(route, key, rule, options.now), degraded: false };
  }
  try {
    return { decision: await store.hit(route, key, rule, options.now), degraded: false };
  } catch {
    return { decision: await memoryStore.hit(route, key, rule, options.now), degraded: true };
  }
}
