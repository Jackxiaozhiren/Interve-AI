/**
 * Shareable, privacy-bounded "Interview Readiness Scorecard".
 *
 * A scorecard is a whitelist projection of an evaluation: track, aggregate
 * score, dimension bars, one evidence quote and one gap. It never carries a
 * name, email, resume, transcript, raw answer, or per-question review. The
 * share token is that projection itself (base64url), so an anonymous visitor
 * can open a link without any database row — there is nothing more to leak.
 */
export interface ScorecardDimension {
  id: string;
  name: string;
  score100: number;
}

export interface ScorecardData {
  v: 1;
  track: string;
  trackZh: string;
  score: number;
  readiness: string;
  dimensions: ScorecardDimension[];
  highlight: string;
  risk: string;
}

const MAX_DIMENSIONS = 5;
const MAX_TEXT = 240;

function clean(value: unknown, max = MAX_TEXT): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/https?:\/\/\S+/gi, "[link]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
    .replace(/1[3-9]\d{9}/g, "[phone]")
    .replace(/\d{8,}/g, "[number]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function clampScore(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

/** Whitelist projection. Unknown keys are dropped before they can be encoded. */
export function sanitizeScorecard(input: unknown): ScorecardData | null {
  if (typeof input !== "object" || input === null) return null;
  const raw = input as Record<string, unknown>;
  const rawDims = Array.isArray(raw.dimensions) ? raw.dimensions : [];
  const dimensions = rawDims
    .slice(0, MAX_DIMENSIONS)
    .map((item) => {
      if (typeof item !== "object" || item === null) return null;
      const d = item as Record<string, unknown>;
      return {
        id: clean(d.id, 48),
        name: clean(d.name, 48),
        score100: clampScore(d.score100),
      };
    })
    .filter((d): d is ScorecardDimension => d !== null && d.name.length > 0);
  if (dimensions.length === 0) return null;
  return {
    v: 1,
    track: clean(raw.track, 32) || "general",
    trackZh: clean(raw.trackZh, 48),
    score: clampScore(raw.score),
    readiness: clean(raw.readiness, 48),
    dimensions,
    highlight: clean(raw.highlight),
    risk: clean(raw.risk),
  };
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(token: string): Uint8Array {
  const base64 = token.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

export function encodeScorecard(data: ScorecardData): string {
  const safe = sanitizeScorecard(data);
  if (!safe) throw new Error("scorecard: no dimensions to encode");
  return toBase64Url(new TextEncoder().encode(JSON.stringify(safe)));
}

export function decodeScorecard(token: string): ScorecardData | null {
  if (!/^[A-Za-z0-9_-]{16,4096}$/.test(token)) return null;
  try {
    const json = new TextDecoder().decode(fromBase64Url(token));
    const parsed: unknown = JSON.parse(json);
    if (typeof parsed !== "object" || parsed === null || (parsed as { v?: unknown }).v !== 1) return null;
    return sanitizeScorecard(parsed);
  } catch {
    return null;
  }
}

export function scorecardShareUrl(origin: string, token: string): string {
  return `${origin.replace(/\/$/, "")}/share/${token}`;
}
