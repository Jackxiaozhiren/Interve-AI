-- ============================================================
-- Route A: subscription lifecycle + webhook idempotency
-- VERSION: 11.0 | DATE: 2026-12-01 | STATUS: PENDING
-- Depends on: 010_user_entitlements.sql
-- ============================================================
-- 010 records a single checkout event and lets any paid tier consume credits.
-- That is not enough for a real Stripe subscription: a repeated webhook can
-- reset a spent ledger, and a canceled or past-due subscription keeps spending.
-- This migration is additive. It never edits 0001-010; the replacement of
-- consume_hosted_credit() is a CREATE OR REPLACE of the function 010 owns.
--
-- No new RLS policy is added. `billing_events` is service_role-only, and the
-- existing owner-only SELECT on `user_entitlements` is unchanged.

alter table public.user_entitlements
  add column if not exists stripe_subscription_id text,
  add column if not exists current_period_end timestamptz;

create index if not exists idx_user_entitlements_stripe_subscription
  on public.user_entitlements (stripe_subscription_id)
  where stripe_subscription_id is not null;

create table if not exists public.billing_events (
  event_id text primary key,
  event_type text not null,
  received_at timestamptz not null default now()
);

alter table public.billing_events enable row level security;

-- service_role bypasses RLS; anon/authenticated get no policy and no grant.
revoke all on table public.billing_events from anon, authenticated;
grant select, insert on table public.billing_events to service_role;

-- Atomic first-write-wins marker. The webhook calls this BEFORE applying any
-- entitlement change, so a replayed Stripe event cannot re-credit a ledger.
create or replace function public.record_billing_event(
  p_event_id text,
  p_event_type text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_event_id is null or length(p_event_id) = 0 then
    return false;
  end if;
  insert into public.billing_events (event_id, event_type)
  values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;
  return found;
end;
$$;

revoke all on function public.record_billing_event(text, text) from public;
grant execute on function public.record_billing_event(text, text) to service_role;

-- 010's consent rule was "paid tier => unlimited". A real subscription also
-- has a status. A canceled or past-due row must fail closed even while its
-- plan_tier still says pro_monthly/pro_quarterly, otherwise Stripe's
-- customer.subscription.deleted event only changes a cosmetic field.
create or replace function public.consume_hosted_credit(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_remaining integer;
  v_tier text;
  v_status text;
begin
  select credits_remaining, plan_tier, status into v_remaining, v_tier, v_status
  from public.user_entitlements where user_id = p_user_id for update;
  if not found then
    insert into public.user_entitlements (user_id, plan_tier, credits_remaining, status)
    values (p_user_id, 'free', 0, 'active');
    return false;
  end if;
  if v_status <> 'active' then return false; end if;
  if v_tier <> 'free' then return true; end if;
  if v_remaining <= 0 then return false; end if;
  update public.user_entitlements
    set credits_remaining = v_remaining - 1, updated_at = now()
    where user_id = p_user_id;
  return true;
end;
$$;

revoke all on function public.consume_hosted_credit(uuid) from public;
grant execute on function public.consume_hosted_credit(uuid) to service_role;
