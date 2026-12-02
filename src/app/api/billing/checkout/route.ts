import { z } from "zod";
import { guardRequest, errorResponse, okResponse, applyQuotaHeaders } from "@/lib/api/guard";
import { getRequestId } from "@/lib/api/request-id";
import { logApi } from "@/lib/api/logging";
import { APP_MODE } from "@/lib/app-mode";
import { outboundRequest } from "@/lib/api/outbound";

export const runtime = "nodejs";

const BodySchema = z.object({ plan: z.enum(["monthly", "quarterly"]) });

const PLAN_PRICE_ENV = {
  monthly: "STRIPE_PRICE_MONTHLY",
  quarterly: "STRIPE_PRICE_QUARTERLY",
} as const;

/** Cloud-only Stripe Checkout. Open-source builds return 404 and never read keys. */
export async function POST(req: Request) {
  const requestId = getRequestId(req);
  if (APP_MODE !== "cloud") {
    return errorResponse("BAD_REQUEST", "Billing is disabled in open-source mode", 404, requestId);
  }

  const gate = await guardRequest(req, {
    route: "billing-checkout",
    schema: BodySchema,
    maxBytes: 2048,
    rateLimit: { limit: 10, windowMs: 60_000 },
  });
  if (!gate.ok) return gate.response;
  const { data, session, quota } = gate.ctx;
  const priceId = process.env[PLAN_PRICE_ENV[data.plan]];
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!priceId || !secret) {
    logApi("billing-checkout", { requestId, status: 503, latencyMs: 0, reason: "missing_stripe_config" });
    return errorResponse("CONFIG_MISCONFIGURED", "Stripe is not configured on this deployment", 503, requestId);
  }

  const origin = new URL(req.url).origin;
  const body = new URLSearchParams({
    mode: "subscription",
    "line_items[0][price]": priceId,
    "line_items[0][quantity]": "1",
    success_url: `${origin}/dashboard?billing=success`,
    cancel_url: `${origin}/dashboard?billing=canceled`,
    client_reference_id: session.id,
    "metadata[user_id]": session.id,
    "metadata[plan]": data.plan,
    // Subscription lifecycle events (renewal, failed payment, cancellation)
    // arrive without the checkout session. Carrying the same identity on the
    // subscription is what lets the webhook find the ledger row later.
    "subscription_data[metadata][user_id]": session.id,
    "subscription_data[metadata][plan]": data.plan,
  });

  const upstream = await outboundRequest<{ id?: string; url?: string }>(
    "https://api.stripe.com/v1/checkout/sessions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Idempotency-Key": requestId,
      },
      body,
      signal: gate.ctx.signal,
    },
  );
  if (!upstream.ok) {
    logApi("billing-checkout", { requestId, status: 502, latencyMs: 0, reason: "stripe_rejected" });
    return errorResponse("UPSTREAM_ERROR", "Stripe could not create a checkout session", 502, requestId);
  }
  const json = upstream.body ?? {};
  if (!json.url || !json.id) {
    return errorResponse("UPSTREAM_ERROR", "Stripe response contained no checkout URL", 502, requestId);
  }
  return applyQuotaHeaders(okResponse({ sessionId: json.id, url: json.url }, requestId), quota);
}
