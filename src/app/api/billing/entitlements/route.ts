import { z } from "zod";
import { guardRequest, okResponse, errorResponse, applyQuotaHeaders } from "@/lib/api/guard";
import { APP_MODE } from "@/lib/app-mode";
import { outboundRequest } from "@/lib/api/outbound";

export const runtime = "nodejs";

/** POST (not GET) so the shared guard can validate an empty JSON body. */
const BodySchema = z.object({});

export async function POST(req: Request) {
  const gate = await guardRequest(req, {
    route: "billing-entitlements",
    schema: BodySchema,
    maxBytes: 1024,
    rateLimit: { limit: 30, windowMs: 60_000 },
  });
  if (!gate.ok) return gate.response;
  const { quota } = gate.ctx;
  if (APP_MODE !== "cloud") {
    // Open source is genuinely unlimited: no ledger, no wall, no spend.
    return applyQuotaHeaders(
      okResponse({ mode: "opensource", planTier: "self_hosted", creditsRemaining: null, status: "active" }, gate.ctx.requestId),
      quota,
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const role = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !role) {
    return errorResponse("CONFIG_MISCONFIGURED", "Entitlement store is not configured", 503, gate.ctx.requestId);
  }
  const res = await outboundRequest<Array<{
    plan_tier: string;
    credits_remaining: number;
    status: string;
    stripe_subscription_id: string | null;
    current_period_end: string | null;
  }>>(
    `${url}/rest/v1/user_entitlements?select=plan_tier,credits_remaining,status,stripe_subscription_id,current_period_end&user_id=eq.${encodeURIComponent(gate.ctx.session.id)}`,
    {
      headers: { apikey: role, Authorization: `Bearer ${role}` },
      signal: gate.ctx.signal,
    },
  );
  if (!res.ok) {
    return errorResponse("UPSTREAM_ERROR", "Could not read entitlement", 502, gate.ctx.requestId);
  }
  const rows = res.body ?? [];
  const row = rows[0] ?? { plan_tier: "free", credits_remaining: 1, status: "active" };
  return applyQuotaHeaders(
    okResponse(
      {
        mode: "cloud",
        planTier: row.plan_tier,
        creditsRemaining: row.credits_remaining,
        status: row.status,
        stripeSubscriptionId: row.stripe_subscription_id,
        currentPeriodEnd: row.current_period_end,
      },
      gate.ctx.requestId,
    ),
    quota,
  );
}
