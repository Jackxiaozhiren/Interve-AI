import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SECRET = "whsec_test_lifecycle_secret";
const USER = "11111111-1111-4111-8111-111111111111";
const URL_BASE = "https://demo.supabase.co";

vi.mock("@/lib/app-mode", () => ({
  APP_MODE: "cloud",
  IS_CLOUD: true,
  FEATURES: { paywall: true, byok: false },
}));

interface OutboundCall {
  url: string;
  init?: RequestInit;
}

const calls: OutboundCall[] = [];
let seenEvents: string[] = [];
let existingRow: Record<string, unknown> | null = null;

const outboundRequest = vi.fn(async (url: string, init?: RequestInit) => {
  calls.push({ url, init });
  if (url.includes("/rpc/record_billing_event")) {
    const body = JSON.parse(String(init?.body ?? "{}")) as { p_event_id?: string };
    const id = body.p_event_id ?? "";
    const fresh = !seenEvents.includes(id);
    seenEvents.push(id);
    return { ok: true, status: 200, body: fresh, code: undefined };
  }
  if (url.includes("user_entitlements?select=")) {
    return { ok: true, status: 200, body: existingRow ? [existingRow] : [], code: undefined };
  }
  if (url.includes("user_entitlements?on_conflict")) {
    return { ok: true, status: 201, body: {}, code: undefined };
  }
  return { ok: true, status: 200, body: {}, code: undefined };
});

vi.mock("@/lib/api/outbound", () => ({ outboundRequest: (...args: Parameters<typeof outboundRequest>) => outboundRequest(...args) }));

import { POST, verifyStripeSignature } from "@/app/api/billing/webhook/route";

function signedBody(payload: unknown, ageSeconds = 0): { raw: string; header: string } {
  const raw = JSON.stringify(payload);
  const timestamp = Math.floor(Date.now() / 1000) - ageSeconds;
  const digest = createHmac("sha256", SECRET).update(`${timestamp}.${raw}`).digest("hex");
  return { raw, header: `t=${timestamp},v1=${digest}` };
}

function request(payload: unknown, ageSeconds = 0): Request {
  const { raw, header } = signedBody(payload, ageSeconds);
  return new Request("http://localhost/api/billing/webhook", {
    method: "POST",
    headers: { "stripe-signature": header, "content-type": "application/json" },
    body: raw,
  });
}

function writtenRow(): Record<string, unknown> | undefined {
  const write = calls.find((c) => c.url.includes("user_entitlements?on_conflict"));
  return write ? (JSON.parse(String(write.init?.body ?? "{}")) as Record<string, unknown>) : undefined;
}

beforeEach(() => {
  calls.length = 0;
  seenEvents = [];
  existingRow = null;
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", URL_BASE);
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service_role_test");
  vi.stubEnv("STRIPE_PRICE_MONTHLY", "price_monthly_test");
  vi.stubEnv("STRIPE_PRICE_QUARTERLY", "price_quarterly_test");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Stripe webhook signature", () => {
  it("accepts a correctly signed body and rejects a tampered one", async () => {
    const { raw, header } = signedBody({ id: "evt_sig", type: "ping" });
    expect(await verifyStripeSignature(raw, header, SECRET)).toBe(true);
    expect(await verifyStripeSignature(`${raw} `, header, SECRET)).toBe(false);
  });

  it("rejects a signature outside the replay window", async () => {
    const { raw, header } = signedBody({ id: "evt_old", type: "ping" }, 301);
    expect(await verifyStripeSignature(raw, header, SECRET)).toBe(false);
  });

  it("rejects an unsigned request before any ledger call", async () => {
    const res = await POST(new Request("http://localhost/api/billing/webhook", {
      method: "POST",
      headers: { "stripe-signature": "t=1,v1=deadbeef" },
      body: "{}",
    }));
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});

describe("subscription lifecycle", () => {
  it("grants the monthly ledger on a paid checkout and records the subscription", async () => {
    const res = await POST(request({
      id: "evt_checkout",
      type: "checkout.session.completed",
      data: {
        object: {
          client_reference_id: USER,
          metadata: { plan: "monthly" },
          customer: "cus_1",
          subscription: "sub_1",
          payment_status: "paid",
        },
      },
    }));
    expect(res.status).toBe(200);
    expect(writtenRow()).toMatchObject({
      user_id: USER,
      plan_tier: "pro_monthly",
      credits_remaining: 120,
      stripe_customer_id: "cus_1",
      stripe_subscription_id: "sub_1",
      status: "active",
    });
  });

  it("does not grant credits for an unpaid checkout", async () => {
    const res = await POST(request({
      id: "evt_unpaid",
      type: "checkout.session.completed",
      data: { object: { client_reference_id: USER, metadata: { plan: "monthly" }, payment_status: "unpaid" } },
    }));
    expect(res.status).toBe(200);
    expect(writtenRow()).toBeUndefined();
  });

  it("replays the same Stripe event without re-crediting the ledger", async () => {
    const event = {
      id: "evt_replay",
      type: "checkout.session.completed",
      data: {
        object: {
          client_reference_id: USER,
          metadata: { plan: "quarterly" },
          customer: "cus_2",
          subscription: "sub_2",
          payment_status: "paid",
        },
      },
    };
    expect((await POST(request(event))).status).toBe(200);
    expect(writtenRow()?.credits_remaining).toBe(400);
    expect((await POST(request(event))).status).toBe(200);
    expect(calls.filter((c) => c.url.includes("on_conflict"))).toHaveLength(1);
  });

  it("renews credits on invoice.payment_succeeded", async () => {
    existingRow = {
      user_id: USER,
      plan_tier: "pro_monthly",
      credits_remaining: 3,
      stripe_customer_id: "cus_3",
      stripe_subscription_id: "sub_3",
      current_period_end: null,
      status: "active",
    };
    const res = await POST(request({
      id: "evt_renew",
      type: "invoice.payment_succeeded",
      data: {
        object: {
          subscription: "sub_3",
          customer: "cus_3",
          lines: { data: [{ price: { id: "price_monthly_test" }, period: { end: 1900000000 } }] },
        },
      },
    }));
    expect(res.status).toBe(200);
    expect(writtenRow()).toMatchObject({ credits_remaining: 120, status: "active" });
  });

  it("fails closed on invoice.payment_failed and on cancellation", async () => {
    existingRow = {
      user_id: USER,
      plan_tier: "pro_quarterly",
      credits_remaining: 100,
      stripe_customer_id: "cus_4",
      stripe_subscription_id: "sub_4",
      current_period_end: null,
      status: "active",
    };
    expect((await POST(request({
      id: "evt_failed",
      type: "invoice.payment_failed",
      data: { object: { subscription: "sub_4" } },
    }))).status).toBe(200);
    expect(writtenRow()).toMatchObject({ credits_remaining: 100, status: "past_due" });

    calls.length = 0;
    expect((await POST(request({
      id: "evt_deleted",
      type: "customer.subscription.deleted",
      data: { object: { id: "sub_4", status: "canceled" } },
    }))).status).toBe(200);
    expect(writtenRow()).toMatchObject({ credits_remaining: 100, status: "canceled" });
  });

  it("rejects an event it cannot bind to a verified user", async () => {
    const res = await POST(request({
      id: "evt_unbound",
      type: "checkout.session.completed",
      data: { object: { client_reference_id: "not-a-uuid", metadata: { plan: "monthly" }, payment_status: "paid" } },
    }));
    expect(res.status).toBe(422);
    expect(calls.some((c) => c.url.includes("on_conflict"))).toBe(false);
  });

  it("records unknown Stripe events without touching the ledger", async () => {
    const res = await POST(request({ id: "evt_unknown", type: "customer.created", data: { object: {} } }));
    expect(res.status).toBe(200);
    expect(calls.some((c) => c.url.includes("on_conflict"))).toBe(false);
  });
});
