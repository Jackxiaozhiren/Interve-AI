/**
 * The single outbound HTTP owner for server-to-server calls.
 *
 * Route A added several server-to-server calls (Stripe Checkout, Supabase
 * REST/RPC) and one browser call. Each writing its own `fetch(...).json()`
 * would have reopened the network-layer debt the ratchet closed, scattered
 * error handling, and — for the browser call — bypassed the shared response
 * reader that keeps quota headers and error envelopes legible.
 *
 * So there is one `fetch` and one parser here, and the parser is the same
 * `readApiJson` every client call uses. A non-2xx answer is reported as
 * `ok: false` with the status intact; callers decide whether that is a 502
 * for their own caller or a retryable upstream hiccup.
 */
import { readApiJson } from "./read-response";

export interface OutboundResult<T> {
  ok: boolean;
  status: number;
  body: T | null;
  /** The upstream error code, when its envelope carried one. */
  code?: string;
}

export async function outboundRequest<T>(
  url: string,
  init?: RequestInit,
): Promise<OutboundResult<T>> {
  const res = await fetch(url, init);
  const parsed = await readApiJson<T>(res);
  if (!parsed.ok) {
    return { ok: false, status: res.status, body: null, code: parsed.failure.code };
  }
  return { ok: true, status: res.status, body: parsed.data };
}
