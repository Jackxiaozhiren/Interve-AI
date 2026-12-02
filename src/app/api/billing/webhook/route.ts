import { NextResponse } from "next/server";
import { getRequestId } from "@/lib/api/request-id";
import { logApi } from "@/lib/api/logging";
import { APP_MODE } from "@/lib/app-mode";
import {
  PLAN_CREDITS,
  isUuid,
  readEntitlementBySubscription,
  recordBillingEvent,
  writeEntitlement,
  type EntitlementStatus,
  type PlanKind,
  type PlanTier,
} from "@/lib/billing/entitlements";

export const runtime = "nodejs";

const MAX_BYTES = 64 * 1024;
const REPLAY_WINDOW_SECONDS = 300;

interface StripeLine {
  price?: { id?: string };
  period?: { end?: number };
}

interface StripeObject {
  id?: string;
  client_reference_id?: string;
  customer?: string;
  subscription?: string;
  payment_status?: string;
  status?: string;
  current_period_end?: number;
  metadata?: Record<string, string>;
  items?: { data?: StripeLine[] };
  lines?: { data?: StripeLine[] };
  parent?: { subscription_details?: { subscription?: string } };
}

interface StripeEvent {
  id?: string;
  type?: string;
  data?: { object?: StripeObject };
}

/** Exported so a guard can prove a tampered or stale payload cannot pass. */
export async function verifyStripeSignature(raw: string, header: string, secret: string): Promise<boolean> {
  const parts = new Map(header.split(",").map((p) => p.split("=") as [string, string]));
  const timestamp = parts.get("t");
  const given = parts.get("v1");
  if (!timestamp || !given || !/^\d+$/.test(timestamp)) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > REPLAY_WINDOW_SECONDS) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${raw}`));
  const expected = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
  if (expected.length !== given.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) diff |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

function jsonResponse(body: { error?: string; received?: boolean }, status: number, requestId: string) {
  return NextResponse.json(body, { status, headers: { "x-request-id": requestId } });
}

function planFrom(metadataPlan: string | undefined, priceId: string | undefined): PlanKind | null {
  if (metadataPlan === "monthly" || metadataPlan === "quarterly") return metadataPlan;
  if (priceId && priceId === process.env.STRIPE_PRICE_MONTHLY) return "monthly";
  if (priceId && priceId === process.env.STRIPE_PRICE_QUARTERLY) return "quarterly";
  return null;
}

function tierOf(plan: PlanKind): PlanTier {
  return plan === "monthly" ? "pro_monthly" : "pro_quarterly";
}

function planOfTier(tier: PlanTier | undefined): PlanKind | null {
  if (tier === "pro_monthly") return "monthly";
  if (tier === "pro_quarterly") return "quarterly";
  return null;
}

function statusFromStripe(status: string | undefined): EntitlementStatus {
  if (status === "active" || status === "trialing") return "active";
  if (status === "canceled" || status === "incomplete_expired") return "canceled";
  return "past_due";
}

function isoFromUnix(seconds: number | undefined): string | null {
  return typeof seconds === "number" && Number.isFinite(seconds)
    ? new Date(seconds * 1000).toISOString()
    : null;
}

function firstPrice(obj: StripeObject): string | undefined {
  return obj.items?.data?.[0]?.price?.id ?? obj.lines?.data?.[0]?.price?.id;
}

async function handleCheckout(obj: StripeObject): Promise<boolean> {
  if (obj.payment_status !== "paid") return true;
  const userId = obj.client_reference_id ?? obj.metadata?.user_id;
  if (!isUuid(userId)) return false;
  const plan = planFrom(obj.metadata?.plan, firstPrice(obj));
  if (!plan) return false;
  return writeEntitlement({
    user_id: userId,
    plan_tier: tierOf(plan),
    credits_remaining: PLAN_CREDITS[plan],
    stripe_customer_id: obj.customer ?? null,
    stripe_subscription_id: obj.subscription ?? null,
    current_period_end: isoFromUnix(obj.current_period_end),
    status: "active",
  });
}

async function handleSubscription(obj: StripeObject, deleted: boolean): Promise<boolean> {
  const subscriptionId = obj.id;
  if (!subscriptionId) return false;
  const existing = await readEntitlementBySubscription(subscriptionId);
  const userId = obj.metadata?.user_id;
  if (!isUuid(userId) && !existing) return false;
  const plan = planFrom(obj.metadata?.plan, firstPrice(obj)) ?? planOfTier(existing?.plan_tier);
  if (!plan) return false;
  const status = deleted ? "canceled" : statusFromStripe(obj.status);
  const credits = status === "active"
    ? existing?.credits_remaining ?? PLAN_CREDITS[plan]
    : existing?.credits_remaining ?? 0;
  return writeEntitlement({
    user_id: (isUuid(userId) ? userId : existing?.user_id) as string,
    plan_tier: tierOf(plan),
    credits_remaining: credits,
    stripe_customer_id: obj.customer ?? existing?.stripe_customer_id ?? null,
    stripe_subscription_id: subscriptionId,
    current_period_end: isoFromUnix(obj.current_period_end) ?? existing?.current_period_end ?? null,
    status,
  });
}

async function handleInvoice(obj: StripeObject, paid: boolean): Promise<boolean> {
  const subscriptionId = obj.subscription ?? obj.parent?.subscription_details?.subscription;
  if (!subscriptionId) return false;
  const existing = await readEntitlementBySubscription(subscriptionId);
  if (!existing) return false;
  const plan = planFrom(undefined, firstPrice(obj)) ?? planOfTier(existing.plan_tier);
  if (!plan) return false;
  return writeEntitlement({
    ...existing,
    plan_tier: tierOf(plan),
    credits_remaining: paid ? PLAN_CREDITS[plan] : existing.credits_remaining,
    stripe_customer_id: obj.customer ?? existing.stripe_customer_id,
    stripe_subscription_id: subscriptionId,
    current_period_end: isoFromUnix(obj.lines?.data?.[0]?.period?.end) ?? existing.current_period_end,
    status: paid ? "active" : "past_due",
  });
}

/** Stripe webhook: the only writer of user_entitlements (service_role, server-only). */
export async function POST(req: Request) {
  const requestId = getRequestId(req);
  if (APP_MODE !== "cloud") {
    return jsonResponse({ error: "billing disabled" }, 404, requestId);
  }
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > MAX_BYTES) return jsonResponse({ error: "payload too large" }, 413, requestId);

  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = req.headers.get("stripe-signature");
  if (!secret || !signature) {
    logApi("billing-webhook", { requestId, status: 503, latencyMs: 0, reason: "missing_webhook_config" });
    return jsonResponse({ error: "webhook not configured" }, 503, requestId);
  }

  const raw = await req.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BYTES) {
    return jsonResponse({ error: "payload too large" }, 413, requestId);
  }
  if (!(await verifyStripeSignature(raw, signature, secret))) {
    logApi("billing-webhook", { requestId, status: 400, latencyMs: 0, reason: "bad_signature" });
    return jsonResponse({ error: "invalid signature" }, 400, requestId);
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(raw) as StripeEvent;
  } catch {
    return jsonResponse({ error: "invalid json" }, 400, requestId);
  }
  if (!event.id || !event.type) {
    return jsonResponse({ error: "event id and type required" }, 400, requestId);
  }

  // First-write-wins: a replay of the same Stripe event must not re-credit a
  // ledger that has already been spent. The marker is committed before any
  // entitlement write, and a failed marker lookup fails closed (503).
  const fresh = await recordBillingEvent(event.id, event.type);
  if (fresh === null) {
    logApi("billing-webhook", { requestId, status: 503, latencyMs: 0, reason: "idempotency_store_unavailable" });
    return jsonResponse({ error: "entitlement store unavailable" }, 503, requestId);
  }
  if (!fresh) return jsonResponse({ received: true }, 200, requestId);

  const obj = event.data?.object;
  let applied = true;
  if (event.type === "checkout.session.completed") {
    applied = obj ? await handleCheckout(obj) : false;
  } else if (event.type === "customer.subscription.deleted") {
    applied = obj ? await handleSubscription(obj, true) : false;
  } else if (event.type === "customer.subscription.created" || event.type === "customer.subscription.updated") {
    applied = obj ? await handleSubscription(obj, false) : false;
  } else if (event.type === "invoice.payment_succeeded") {
    applied = obj ? await handleInvoice(obj, true) : false;
  } else if (event.type === "invoice.payment_failed") {
    applied = obj ? await handleInvoice(obj, false) : false;
  }

  if (!applied) {
    logApi("billing-webhook", { requestId, status: 422, latencyMs: 0, reason: "event_not_applied" });
    return jsonResponse({ error: "event could not be applied" }, 422, requestId);
  }
  return jsonResponse({ received: true }, 200, requestId);
}
