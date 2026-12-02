/**
 * Per-session turn and estimated-token fuse.
 *
 * The existing IP rate limit and per-user daily call budget bound *frequency*.
 * They do not bound how many billable tokens one long interview session can
 * push through before either ceiling trips. This fuse is deliberately cheap,
 * memory-only and opt-in per route; a restart clears it (acceptable for a
 * cost guard, unlike a paid quota). Deployments on multiple instances should
 * mirror these counters in shared storage — see LIVE_LAUNCH_CHECKLIST.
 */
export interface SessionBudgetRule {
  maxTurns?: number;
  maxTokens?: number;
  /** Rolling window; defaults to 24h. */
  windowMs?: number;
}

export interface SessionBudgetResult {
  allowed: boolean;
  remainingTurns: number;
  remainingTokens: number;
  retryAfterMs: number;
  reason?: "turn_limit" | "token_limit";
}

interface Bucket {
  turns: number;
  tokens: number;
  resetAt: number;
}

const DEFAULT_WINDOW_MS = 24 * 60 * 60 * 1000;
const DEFAULT_MAX_TURNS = 120;
const DEFAULT_MAX_TOKENS = 120_000;
const MAX_BUCKETS = 20_000;
const buckets = new Map<string, Bucket>();

/** Rough upper bound: 4 UTF-16 code units ≈ 1 token for mixed CN/EN text. */
export function estimateTokens(value: unknown): number {
  const text = typeof value === "string" ? value : JSON.stringify(value ?? "");
  return Math.ceil(text.length / 4);
}

export function checkSessionBudget(
  route: string,
  sessionId: string,
  rule: SessionBudgetRule,
  estimatedTokens = 0,
  now = Date.now()
): SessionBudgetResult {
  if (!sessionId) {
    return {
      allowed: true,
      remainingTurns: Number.MAX_SAFE_INTEGER,
      remainingTokens: Number.MAX_SAFE_INTEGER,
      retryAfterMs: 0,
    };
  }
  const windowMs = rule.windowMs && rule.windowMs > 0 ? rule.windowMs : DEFAULT_WINDOW_MS;
  const maxTurns = rule.maxTurns ?? DEFAULT_MAX_TURNS;
  const maxTokens = rule.maxTokens ?? DEFAULT_MAX_TOKENS;
  const key = `${route}:${sessionId}`;
  const current = buckets.get(key);
  const bucket: Bucket =
    current && current.resetAt > now ? current : { turns: 0, tokens: 0, resetAt: now + windowMs };

  if (buckets.size >= MAX_BUCKETS && !buckets.has(key)) {
    const oldest = buckets.keys().next().value as string | undefined;
    if (oldest) buckets.delete(oldest);
  }

  const nextTurns = bucket.turns + 1;
  const nextTokens = bucket.tokens + Math.max(0, Math.ceil(estimatedTokens));
  if (nextTurns > maxTurns) {
    return {
      allowed: false,
      remainingTurns: 0,
      remainingTokens: Math.max(0, maxTokens - bucket.tokens),
      retryAfterMs: Math.max(1000, bucket.resetAt - now),
      reason: "turn_limit",
    };
  }
  if (nextTokens > maxTokens) {
    return {
      allowed: false,
      remainingTurns: Math.max(0, maxTurns - bucket.turns),
      remainingTokens: 0,
      retryAfterMs: Math.max(1000, bucket.resetAt - now),
      reason: "token_limit",
    };
  }

  buckets.set(key, { ...bucket, turns: nextTurns, tokens: nextTokens });
  return {
    allowed: true,
    remainingTurns: maxTurns - nextTurns,
    remainingTokens: maxTokens - nextTokens,
    retryAfterMs: Math.max(0, bucket.resetAt - now),
  };
}

export function resetSessionBudgets() {
  buckets.clear();
}
