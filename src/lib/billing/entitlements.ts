/**
 * Cloud entitlement store. Open-source mode is a no-op: there is no ledger,
 * no wall and no network call. In cloud mode the atomic Postgres functions in
 * migrations 010/011 decide whether a hosted evaluation may start, and the
 * Stripe webhook is the only writer of the ledger.
 */
import { APP_MODE } from "@/lib/app-mode";
import { outboundRequest } from "@/lib/api/outbound";

export type CreditDecision =
  | { kind: "unlimited" }
  | { kind: "allowed" }
  | { kind: "exhausted" }
  | { kind: "unconfigured" };

export type PlanKind = "monthly" | "quarterly";
export type PlanTier = "free" | "pro_monthly" | "pro_quarterly";
export type EntitlementStatus = "active" | "canceled" | "past_due";

export const PLAN_CREDITS: Record<PlanKind, number> = { monthly: 120, quarterly: 400 };

export interface EntitlementRow {
  user_id: string;
  plan_tier: PlanTier;
  credits_remaining: number;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  current_period_end: string | null;
  status: EntitlementStatus;
  updated_at?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

function adminConfig(): { url: string; role: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const role = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && role ? { url, role } : null;
}

function adminHeaders(role: string, extra: Record<string, string> = {}): Record<string, string> {
  return { apikey: role, Authorization: `Bearer ${role}`, ...extra };
}

export async function consumeHostedCredit(userId: string | undefined): Promise<CreditDecision> {
  if (APP_MODE !== "cloud") return { kind: "unlimited" };
  if (!isUuid(userId)) return { kind: "exhausted" };
  const config = adminConfig();
  if (!config) return { kind: "unconfigured" };

  const res = await outboundRequest<boolean>(`${config.url}/rest/v1/rpc/consume_hosted_credit`, {
    method: "POST",
    headers: adminHeaders(config.role, { "Content-Type": "application/json" }),
    body: JSON.stringify({ p_user_id: userId }),
  });
  if (!res.ok) return { kind: "unconfigured" };
  return res.body === true ? { kind: "allowed" } : { kind: "exhausted" };
}

/**
 * First-write-wins marker for a Stripe event. `null` means the ledger could
 * not be reached, so the webhook must fail closed rather than grant credits.
 */
export async function recordBillingEvent(eventId: string, eventType: string): Promise<boolean | null> {
  const config = adminConfig();
  if (!config) return null;
  const res = await outboundRequest<boolean>(`${config.url}/rest/v1/rpc/record_billing_event`, {
    method: "POST",
    headers: adminHeaders(config.role, { "Content-Type": "application/json" }),
    body: JSON.stringify({ p_event_id: eventId, p_event_type: eventType }),
  });
  return res.ok ? res.body === true : null;
}

async function readEntitlement(query: string): Promise<EntitlementRow | null> {
  const config = adminConfig();
  if (!config) return null;
  const res = await outboundRequest<EntitlementRow[]>(
    `${config.url}/rest/v1/user_entitlements?select=user_id,plan_tier,credits_remaining,stripe_customer_id,stripe_subscription_id,current_period_end,status,updated_at&${query}`,
    { headers: adminHeaders(config.role) },
  );
  if (!res.ok) return null;
  return res.body?.[0] ?? null;
}

export function readEntitlementByUser(userId: string): Promise<EntitlementRow | null> {
  return isUuid(userId) ? readEntitlement(`user_id=eq.${encodeURIComponent(userId)}`) : Promise.resolve(null);
}

export function readEntitlementBySubscription(subscriptionId: string): Promise<EntitlementRow | null> {
  return subscriptionId
    ? readEntitlement(`stripe_subscription_id=eq.${encodeURIComponent(subscriptionId)}`)
    : Promise.resolve(null);
}

/** service_role-only upsert. Never called from a browser or an anon route. */
export async function writeEntitlement(row: EntitlementRow): Promise<boolean> {
  const config = adminConfig();
  if (!config || !isUuid(row.user_id)) return false;
  const res = await outboundRequest(`${config.url}/rest/v1/user_entitlements?on_conflict=user_id`, {
    method: "POST",
    headers: adminHeaders(config.role, {
      "Content-Type": "application/json",
      // PostgREST returns 201 with an empty body unless representation is
      // requested. The shared JSON reader treats an empty 2xx as malformed,
      // which made a successful ledger write look like a 422 to the webhook.
      Prefer: "resolution=merge-duplicates,return=representation",
    }),
    body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }),
  });
  return res.ok;
}
