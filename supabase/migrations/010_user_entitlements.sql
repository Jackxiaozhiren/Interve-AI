-- ============================================================
-- Route A: minimal cloud entitlement ledger
-- VERSION: 10.0 | DATE: 2026-11-30 | STATUS: PENDING
-- Depends on: Supabase Auth (auth.users) + 002/003 ownership policies
-- ============================================================
-- Open-source mode never reads this table. In cloud mode the webhook is the
-- only writer (service_role, which bypasses RLS); a signed-in candidate can
-- read their own row and nothing else. Free starts with one hosted interview.
-- Additive only: never edit migrations 0001-009.

create table if not exists public.user_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan_tier text not null default 'free' check (plan_tier in ('free', 'pro_monthly', 'pro_quarterly')),
  credits_remaining integer not null default 1 check (credits_remaining >= 0),
  stripe_customer_id text,
  status text not null default 'active' check (status in ('active', 'canceled', 'past_due')),
  updated_at timestamptz not null default now()
);

alter table public.user_entitlements enable row level security;

drop policy if exists "Owner reads own entitlement" on public.user_entitlements;
create policy "Owner reads own entitlement"
  on public.user_entitlements
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- No INSERT/UPDATE/DELETE policy is granted to authenticated or anon. The
-- Stripe webhook writes with the service_role key from the server only.

-- Atomic consume: a free row is decremented once per hosted evaluation; paid
-- plans are unlimited. FOR UPDATE keeps concurrent requests from both passing
-- on the last credit. service_role only, never callable by a browser.
create or replace function public.consume_hosted_credit(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_remaining integer;
  v_tier text;
begin
  select credits_remaining, plan_tier into v_remaining, v_tier
  from public.user_entitlements where user_id = p_user_id for update;
  if not found then
    insert into public.user_entitlements (user_id, plan_tier, credits_remaining)
    values (p_user_id, 'free', 0);
    return false;
  end if;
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
