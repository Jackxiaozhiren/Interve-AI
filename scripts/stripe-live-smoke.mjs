#!/usr/bin/env node
/**
 * Real Stripe test-mode subscription smoke for APP_MODE=cloud.
 *
 * The subscription and its events are created against live Stripe APIs in
 * test mode. Stripe cannot deliver to localhost, so this script replays the
 * real event JSON to the local webhook with a valid signature from a Stripe
 * webhook endpoint. No event body is fabricated and no payment is mocked.
 *
 * Usage:
 *   node scripts/stripe-live-smoke.mjs setup
 *   # restart the app with the updated .env.local
 *   node scripts/stripe-live-smoke.mjs subscribe
 *   node scripts/stripe-live-smoke.mjs status
 */
import { createHmac, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const ENV_PATH = resolve(ROOT, ".env.local");
const PROJECT_REF = "bfgglzjltfvfpobzscet";
const WEBHOOK_EVENTS = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.payment_succeeded",
  "invoice.payment_failed",
];

function readEnv() {
  const out = {};
  if (!readFileSync(ENV_PATH, "utf8")) return out;
  for (const line of readFileSync(ENV_PATH, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const at = trimmed.indexOf("=");
    if (at <= 0) continue;
    out[trimmed.slice(0, at)] = trimmed.slice(at + 1);
  }
  return out;
}

function requireEnv(env, name) {
  const value = process.env[name] ?? env[name];
  if (!value) throw new Error(`missing ${name} — run the setup step first`);
  return value;
}

function upsertEnv(updates) {
  const lines = readFileSync(ENV_PATH, "utf8").split("\n");
  const names = new Set(Object.keys(updates));
  const kept = lines.filter((line) => {
    const at = line.indexOf("=");
    return line.trim().startsWith("#") || at <= 0 || !names.has(line.slice(0, at));
  });
  while (kept.length && kept[kept.length - 1].trim() === "") kept.pop();
  for (const [key, value] of Object.entries(updates)) kept.push(`${key}=${value}`);
  writeFileSync(ENV_PATH, `${kept.join("\n")}\n`, { mode: 0o600 });
}

async function stripe(env, path, { method = "GET", form = {}, query = {} } = {}) {
  const secret = requireEnv(env, "STRIPE_SECRET_KEY");
  const url = new URL(`https://api.stripe.com/v1${path}`);
  for (const [key, value] of Object.entries(query)) {
    // Stripe array params are repeated keys (`types[]=a&types[]=b`), not a
    // comma-joined value. `set()` collapsed the array into one string, which
    // made /events return an empty page even though the subscription existed.
    if (Array.isArray(value)) {
      for (const item of value) url.searchParams.append(key, String(item));
    } else {
      url.searchParams.set(key, String(value));
    }
  }
  const body = method === "GET" ? undefined : new URLSearchParams(
    Object.entries(form).map(([key, value]) => [key, String(value)]),
  );
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${secret}`, ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
    body,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Stripe ${method} ${path} -> ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

function supabaseAdminKey() {
  const raw = execFileSync(
    "supabase",
    ["projects", "api-keys", "--project-ref", PROJECT_REF, "--reveal", "--output", "json"],
    { encoding: "utf8", cwd: ROOT },
  );
  const keys = JSON.parse(raw);
  const key = keys.find((k) => k.type === "secret") ?? keys.find((k) => k.name === "service_role");
  if (!key?.api_key) throw new Error("Supabase service role key not available from CLI");
  return key.api_key;
}

async function createSupabaseUser(env, role) {
  const res = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: { apikey: role, Authorization: `Bearer ${role}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      email: `stripe-smoke-${Date.now()}@example.com`,
      email_confirm: true,
      password: randomUUID(),
      user_metadata: { name: "Stripe Smoke" },
    }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase admin create user -> ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text).id;
}

async function setup() {
  const env = readEnv();
  if (!process.env.STRIPE_SECRET_KEY && !env.STRIPE_SECRET_KEY) {
    throw new Error("add STRIPE_SECRET_KEY=sk_test_... to .env.local first");
  }
  const stamp = Date.now();
  const monthly = await stripe(env, "/prices", {
    method: "POST",
    form: {
      unit_amount: "2900",
      currency: "usd",
      "recurring[interval]": "month",
      "product_data[name]": `Interve AI Pro Monthly smoke ${stamp}`,
    },
  });
  const quarterly = await stripe(env, "/prices", {
    method: "POST",
    form: {
      unit_amount: "9900",
      currency: "usd",
      "recurring[interval]": "month",
      "recurring[interval_count]": "3",
      "product_data[name]": `Interve AI Pro Quarterly smoke ${stamp}`,
    },
  });
  const endpointForm = {
    url: "https://example.com/interveai-stripe-smoke",
    description: `Interve AI local smoke ${stamp}`,
  };
  WEBHOOK_EVENTS.forEach((event, i) => { endpointForm[`enabled_events[${i}]`] = event; });
  const endpoint = await stripe(env, "/webhook_endpoints", { method: "POST", form: endpointForm });
  const role = supabaseAdminKey();
  const userId = await createSupabaseUser(env, role);

  upsertEnv({
    APP_MODE: "cloud",
    NEXT_PUBLIC_APP_MODE: "cloud",
    STRIPE_PRICE_MONTHLY: monthly.id,
    STRIPE_PRICE_QUARTERLY: quarterly.id,
    STRIPE_WEBHOOK_SECRET: endpoint.secret,
    STRIPE_SMOKE_WEBHOOK_ID: endpoint.id,
    STRIPE_SMOKE_USER_ID: userId,
    SUPABASE_SERVICE_ROLE_KEY: role,
  });
  console.log(JSON.stringify({
    monthlyPrice: monthly.id,
    quarterlyPrice: quarterly.id,
    webhookEndpoint: endpoint.id,
    smokeUser: userId,
    next: "restart the app, then run subscribe",
  }, null, 2));
}

function sign(raw, secret) {
  const timestamp = Math.floor(Date.now() / 1000);
  const digest = createHmac("sha256", secret).update(`${timestamp}.${raw}`).digest("hex");
  return `t=${timestamp},v1=${digest}`;
}

async function fetchEvents(env, subscriptionId) {
  const wanted = new Set(["customer.subscription.created", "customer.subscription.updated", "invoice.payment_succeeded", "invoice.payment_failed"]);
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const page = await stripe(env, "/events", {
      query: { limit: 100, "types[]": [...wanted] },
    });
    const matches = (page.data ?? []).filter((event) => {
      const object = event.data?.object ?? {};
      return object.id === subscriptionId || object.subscription === subscriptionId || object.parent?.subscription_details?.subscription === subscriptionId;
    });
    if (matches.length >= 2) return matches.sort((a, b) => a.created - b.created);
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("Stripe events for the new subscription did not appear in time");
}

async function localWebhook(env, event) {
  const raw = JSON.stringify(event);
  const url = process.env.STRIPE_SMOKE_WEBHOOK_URL ?? "http://localhost:3000/api/billing/webhook";
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "stripe-signature": sign(raw, requireEnv(env, "STRIPE_WEBHOOK_SECRET")),
    },
    body: raw,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${event.type} replay -> ${res.status}: ${text.slice(0, 300)}`);
  return event.type;
}

async function subscribe() {
  const env = readEnv();
  const userId = requireEnv(env, "STRIPE_SMOKE_USER_ID");
  const priceId = requireEnv(env, "STRIPE_PRICE_MONTHLY");
  const customer = await stripe(env, "/customers", {
    method: "POST",
    form: {
      email: "stripe-smoke@example.com",
      payment_method: "pm_card_visa",
      "invoice_settings[default_payment_method]": "pm_card_visa",
    },
  });
  const subscription = await stripe(env, "/subscriptions", {
    method: "POST",
    form: {
      customer: customer.id,
      "items[0][price]": priceId,
      "metadata[user_id]": userId,
      "metadata[plan]": "monthly",
      "payment_behavior": "allow_incomplete",
    },
  });
  // Persist the identity before polling: if event delivery is slow, a rerun can
  // resume from the same subscription instead of creating another one.
  upsertEnv({
    STRIPE_SMOKE_CUSTOMER_ID: customer.id,
    STRIPE_SMOKE_SUBSCRIPTION_ID: subscription.id,
  });
  const events = await fetchEvents(env, subscription.id);
  const applied = [];
  for (const event of events) applied.push(await localWebhook(env, event));
  console.log(JSON.stringify({
    customer: customer.id,
    subscription: subscription.id,
    subscriptionStatus: subscription.status,
    eventsApplied: applied,
  }, null, 2));
}

async function status() {
  const env = readEnv();
  const url = requireEnv(env, "NEXT_PUBLIC_SUPABASE_URL");
  const role = requireEnv(env, "SUPABASE_SERVICE_ROLE_KEY");
  const userId = requireEnv(env, "STRIPE_SMOKE_USER_ID");
  const res = await fetch(
    `${url}/rest/v1/user_entitlements?select=plan_tier,credits_remaining,status,stripe_subscription_id,current_period_end&user_id=eq.${encodeURIComponent(userId)}`,
    { headers: { apikey: role, Authorization: `Bearer ${role}` } },
  );
  const text = await res.text();
  if (!res.ok) throw new Error(`entitlement read -> ${res.status}: ${text.slice(0, 300)}`);
  const rows = JSON.parse(text);
  if (!rows.length) throw new Error("no entitlement row — check that migrations 010/011 are applied");
  console.log(JSON.stringify(rows[0], null, 2));
}

const command = process.argv[2];
if (command === "setup") await setup();
else if (command === "subscribe") await subscribe();
else if (command === "status") await status();
else {
  console.error("usage: node scripts/stripe-live-smoke.mjs setup|subscribe|status");
  process.exitCode = 1;
}
