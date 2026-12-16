-- Push notifications (phase 6, docs/fase6-plan.md).
--
-- push_subscriptions:       one Web Push subscription per user and device.
-- notification_preferences: one row per user with a switch per notification
--                           type and "hide amounts". A missing row means the
--                           defaults (everything on, amounts shown).
-- notification_log:         notifications that must go out only once (budget
--                           thresholds, card reminders, weekly summary, start
--                           of month). The notify function inserts the row
--                           before sending; whoever inserts it sends it.
--
-- The notify function (service_role) reads and writes these tables for every
-- user; the app only touches its own rows through RLS.

-- ---------------------------------------------------------------------------
-- push_subscriptions
-- ---------------------------------------------------------------------------

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Push service URL (e.g. web.push.apple.com/...). Identifies the device.
  endpoint text not null,
  -- Client keys from PushSubscription.toJSON().keys, base64url.
  p256dh text not null,
  auth text not null,
  -- Short label shown in the app, e.g. "iPhone".
  device text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),

  constraint push_subscriptions_user_endpoint_key unique (user_id, endpoint),
  constraint push_subscriptions_endpoint_https check (
    endpoint like 'https://%' and char_length(endpoint) <= 1000
  ),
  constraint push_subscriptions_keys_length check (
    char_length(p256dh) between 1 and 200 and char_length(auth) between 1 and 100
  ),
  constraint push_subscriptions_device_length check (device is null or char_length(device) <= 40)
);

alter table public.push_subscriptions enable row level security;

create policy push_subscriptions_select_own on public.push_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy push_subscriptions_insert_own on public.push_subscriptions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy push_subscriptions_update_own on public.push_subscriptions
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy push_subscriptions_delete_own on public.push_subscriptions
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- ---------------------------------------------------------------------------
-- notification_preferences
-- ---------------------------------------------------------------------------

create table public.notification_preferences (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  -- A Gmail import left a transaction in "Por revisar".
  new_review boolean not null default true,
  -- An email the Santander reader did not recognize.
  unrecognized_email boolean not null default true,
  -- 80 % and 100 % of what you can spend.
  budget boolean not null default true,
  -- Day before the statement and payment day.
  card boolean not null default true,
  -- Sunday evening summary.
  weekly boolean not null default true,
  -- Day 1: the month's budget is ready.
  month_start boolean not null default true,
  -- Leave amounts out of the notification text.
  hide_amounts boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger notification_preferences_set_updated_at
  before update on public.notification_preferences
  for each row execute function public.set_updated_at();

alter table public.notification_preferences enable row level security;

create policy notification_preferences_select_own on public.notification_preferences
  for select to authenticated using ((select auth.uid()) = user_id);
create policy notification_preferences_insert_own on public.notification_preferences
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy notification_preferences_update_own on public.notification_preferences
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.notification_preferences from anon;
grant select, insert, update on public.notification_preferences to authenticated;

-- ---------------------------------------------------------------------------
-- notification_log
-- ---------------------------------------------------------------------------

create table public.notification_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  -- What makes it unique within its kind: the month ("2026-12"), the date
  -- ("2026-12-13") or account and date ("<account id>:2026-12-04").
  period_key text not null,
  sent_at timestamptz not null default now(),

  constraint notification_log_kind_check check (
    kind in ('budget_80', 'budget_100', 'card_cut', 'card_payment', 'weekly', 'month_start')
  ),
  constraint notification_log_period_key_length check (char_length(period_key) between 1 and 100),
  constraint notification_log_once_key unique (user_id, kind, period_key)
);

alter table public.notification_log enable row level security;

-- Users may read their own log; only service_role (which bypasses RLS) writes.
create policy notification_log_select_own on public.notification_log
  for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.notification_log from anon, authenticated;
grant select on public.notification_log to authenticated;

-- ---------------------------------------------------------------------------
-- ensure_budget_month_for_user
-- ---------------------------------------------------------------------------

-- Same copy-forward as ensure_budget_month(date), for a given user, so the
-- notify function can prepare the month before "Tu presupuesto de … está
-- listo". Only service_role may run it: it trusts p_user.
create or replace function public.ensure_budget_month_for_user(p_user uuid, p_month date)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_source public.budget_months%rowtype;
  v_inserted integer;
begin
  if p_user is null then
    raise exception 'user required' using errcode = '22004';
  end if;

  if exists (select 1 from public.budget_months where user_id = p_user and month = v_month) then
    return false;
  end if;

  select * into v_source
  from public.budget_months
  where user_id = p_user and month < v_month
  order by month desc
  limit 1;

  if not found then
    return false;
  end if;

  insert into public.budget_months (user_id, month, savings_pct)
  values (p_user, v_month, v_source.savings_pct)
  on conflict (user_id, month) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted = 0 then
    return false;
  end if;

  insert into public.budget_income_sources (user_id, month, name, amount_cents, sort_order)
  select p_user, v_month, s.name, s.amount_cents, s.sort_order
  from public.budget_income_sources s
  where s.user_id = p_user and s.month = v_source.month;

  insert into public.budget_category_limits (user_id, month, category_id, limit_cents)
  select p_user, v_month, l.category_id, l.limit_cents
  from public.budget_category_limits l
  join public.categories c on c.id = l.category_id
  where l.user_id = p_user and l.month = v_source.month and not c.archived;

  return true;
end;
$$;

revoke all on function public.ensure_budget_month_for_user(uuid, date) from public, anon, authenticated;
grant execute on function public.ensure_budget_month_for_user(uuid, date) to service_role;
