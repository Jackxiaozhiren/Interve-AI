/**
 * V3 Phase 2: keyless, low-friction Beta feedback.
 *
 * The shared guard owns request id, IP rate limit, body cap and Zod validation.
 * No session is required — the blind test and /demo are intentionally keyless —
 * and no provider budget is spent. In open-source mode, or when Supabase is not
 * configured, the route answers success and records a PII-free log line rather
 * than failing the candidate's flow. Cloud mode writes one bounded row.
 */
import { guardRequest, okResponse, errorResponse, applyQuotaHeaders } from "@/lib/api/guard";
import { outboundRequest } from "@/lib/api/outbound";
import { logApi } from "@/lib/api/logging";
import { APP_MODE } from "@/lib/app-mode";
import { FeedbackSchema } from "@/lib/feedback";

export const runtime = "nodejs";

const ROUTE = "feedback";

export async function POST(req: Request) {
  const started = performance.now();
  const done = (status: number, reason: string, requestId: string) =>
    logApi(ROUTE, {
      requestId,
      status,
      latencyMs: Math.round(performance.now() - started),
      reason,
    });

  const gate = await guardRequest(req, {
    route: ROUTE,
    schema: FeedbackSchema,
    maxBytes: 8 * 1024,
    rateLimit: { limit: 10, windowMs: 60_000 },
    requireSession: false,
  });
  if (!gate.ok) return gate.response;
  const { requestId, data, quota, signal } = gate.ctx;

  if (APP_MODE !== "cloud") {
    done(200, "local_only", requestId);
    return applyQuotaHeaders(okResponse({ stored: false, mode: "opensource" }, requestId), quota);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    done(200, "supabase_unavailable", requestId);
    return applyQuotaHeaders(okResponse({ stored: false, mode: "cloud_unconfigured" }, requestId), quota);
  }

  const written = await outboundRequest<Array<{ rating: number }>>(
    `${url}/rest/v1/beta_feedback`,
    {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        // An empty 201 body would look malformed to the shared JSON reader.
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        rating: data.rating,
        friction_tag: data.friction_tag,
        comment: data.comment ?? "",
        created_at: new Date().toISOString(),
      }),
      signal,
    }
  );
  if (!written.ok) {
    done(502, "supabase_insert_failed", requestId);
    return errorResponse("UPSTREAM_ERROR", "Feedback could not be stored", 502, requestId);
  }

  done(200, "stored", requestId);
  return applyQuotaHeaders(okResponse({ stored: true, mode: "cloud" }, requestId), quota);
}
