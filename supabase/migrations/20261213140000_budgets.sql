-- Monthly budget: one total budget per month.
--
-- budget = planned income (sum of income sources) - savings (savings_pct of it)
--
-- The configuration is stored per month, so changing it never alters past
-- months. ensure_budget_month() copies the latest earlier configuration into a
-- month that has none. Optional limits apply only to the chosen categories.

create table public.budget_months (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- First day of the month.
  month date not null,
  savings_pct smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint budget_months_user_month_key unique (user_id, month),
  constraint budget_months_first_day check (extract(day from month) = 1),
  constraint budget_months_savings_pct_range check (savings_pct between 0 and 100)
);

create table public.budget_income_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month date not null,
  name text not null,
  amount_cents bigint not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint budget_income_sources_month_fk foreign key (user_id, month)
    references public.budget_months (user_id, month) on delete cascade,
  constraint budget_income_sources_name_length check (char_length(btrim(name)) between 1 and 40),
  constraint budget_income_sources_amount_positive check (amount_cents > 0)
);

create index budget_income_sources_month_idx on public.budget_income_sources (user_id, month);

create table public.budget_category_limits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month date not null,
  category_id uuid not null,
  limit_cents bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint budget_category_limits_month_fk foreign key (user_id, month)
    references public.budget_months (user_id, month) on delete cascade,
  -- Same pattern as transactions: the category must belong to the same user.
  -- Deleting a category with limits fails (archive it instead).
  constraint budget_category_limits_category_fk foreign key (category_id, user_id)
    references public.categories (id, user_id) on delete no action,
  constraint budget_category_limits_month_category_key unique (user_id, month, category_id),
  constraint budget_category_limits_amount_positive check (limit_cents > 0)
);

create index budget_category_limits_category_idx on public.budget_category_limits (category_id);

create trigger budget_months_set_updated_at
  before update on public.budget_months
  for each row execute function public.set_updated_at();

create trigger budget_income_sources_set_updated_at
  before update on public.budget_income_sources
  for each row execute function public.set_updated_at();

create trigger budget_category_limits_set_updated_at
  before update on public.budget_category_limits
  for each row execute function public.set_updated_at();

-- Limits only make sense on expense categories.
create or replace function public.budget_category_limits_check_kind()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_kind text;
begin
  select c.kind into v_kind from public.categories c where c.id = new.category_id;
  if v_kind is distinct from 'expense' then
    raise exception 'budget limits require an expense category (got %)', v_kind
      using errcode = '23514', constraint = 'budget_category_limits_category_kind';
  end if;
  return new;
end;
$$;

create trigger budget_category_limits_check_kind
  before insert or update of category_id on public.budget_category_limits
  for each row execute function public.budget_category_limits_check_kind();

-- Row level security: each user only sees and writes their own rows.

alter table public.budget_months enable row level security;
alter table public.budget_income_sources enable row level security;
alter table public.budget_category_limits enable row level security;

create policy budget_months_select_own on public.budget_months
  for select to authenticated using ((select auth.uid()) = user_id);
create policy budget_months_insert_own on public.budget_months
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy budget_months_update_own on public.budget_months
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy budget_months_delete_own on public.budget_months
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy budget_income_sources_select_own on public.budget_income_sources
  for select to authenticated using ((select auth.uid()) = user_id);
create policy budget_income_sources_insert_own on public.budget_income_sources
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy budget_income_sources_update_own on public.budget_income_sources
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy budget_income_sources_delete_own on public.budget_income_sources
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy budget_category_limits_select_own on public.budget_category_limits
  for select to authenticated using ((select auth.uid()) = user_id);
create policy budget_category_limits_insert_own on public.budget_category_limits
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy budget_category_limits_update_own on public.budget_category_limits
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy budget_category_limits_delete_own on public.budget_category_limits
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.budget_months from anon;
revoke all on public.budget_income_sources from anon;
revoke all on public.budget_category_limits from anon;
grant select, insert, update, delete on public.budget_months to authenticated;
grant select, insert, update, delete on public.budget_income_sources to authenticated;
grant select, insert, update, delete on public.budget_category_limits to authenticated;

-- Copies the latest earlier configuration into p_month when it has none.
-- Idempotent: a month that already exists is left untouched. Limits on
-- archived categories are not copied. Returns true if it created the month.
-- security invoker: runs with the caller's RLS, so it only sees their data.
create or replace function public.ensure_budget_month(p_month date)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_month date := date_trunc('month', p_month)::date;
  v_source public.budget_months%rowtype;
  v_inserted integer;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if exists (select 1 from public.budget_months where user_id = v_user and month = v_month) then
    return false;
  end if;

  select * into v_source
  from public.budget_months
  where user_id = v_user and month < v_month
  order by month desc
  limit 1;

  if not found then
    return false;
  end if;

  insert into public.budget_months (user_id, month, savings_pct)
  values (v_user, v_month, v_source.savings_pct)
  on conflict (user_id, month) do nothing;
  get diagnostics v_inserted = row_count;

  -- Another call created it meanwhile: do not copy twice.
  if v_inserted = 0 then
    return false;
  end if;

  insert into public.budget_income_sources (user_id, month, name, amount_cents, sort_order)
  select v_user, v_month, s.name, s.amount_cents, s.sort_order
  from public.budget_income_sources s
  where s.user_id = v_user and s.month = v_source.month;

  insert into public.budget_category_limits (user_id, month, category_id, limit_cents)
  select v_user, v_month, l.category_id, l.limit_cents
  from public.budget_category_limits l
  join public.categories c on c.id = l.category_id
  where l.user_id = v_user and l.month = v_source.month and not c.archived;

  return true;
end;
$$;

-- Saves a month's whole configuration at once, replacing its sources and limits.
-- p_sources: [{"name": text, "amount_cents": int}], p_limits: [{"category_id": uuid, "limit_cents": int}]
create or replace function public.save_budget_month(
  p_month date,
  p_savings_pct smallint,
  p_sources jsonb,
  p_limits jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_month date := date_trunc('month', p_month)::date;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  insert into public.budget_months (user_id, month, savings_pct)
  values (v_user, v_month, p_savings_pct)
  on conflict (user_id, month) do update set savings_pct = excluded.savings_pct;

  delete from public.budget_income_sources where user_id = v_user and month = v_month;
  delete from public.budget_category_limits where user_id = v_user and month = v_month;

  insert into public.budget_income_sources (user_id, month, name, amount_cents, sort_order)
  select v_user, v_month, btrim(s.name), s.amount_cents, (s.ord - 1)::integer
  from jsonb_to_recordset(coalesce(p_sources, '[]'::jsonb)) with ordinality
    as s(name text, amount_cents bigint, ord bigint);

  insert into public.budget_category_limits (user_id, month, category_id, limit_cents)
  select v_user, v_month, l.category_id, l.limit_cents
  from jsonb_to_recordset(coalesce(p_limits, '[]'::jsonb))
    as l(category_id uuid, limit_cents bigint);
end;
$$;

revoke all on function public.ensure_budget_month(date) from public, anon;
revoke all on function public.save_budget_month(date, smallint, jsonb, jsonb) from public, anon;
grant execute on function public.ensure_budget_month(date) to authenticated;
grant execute on function public.save_budget_month(date, smallint, jsonb, jsonb) to authenticated;

-- Confirmed income and expense totals per month, account and category.
-- Transfers are left out: they are neither income nor expense. Budget and
-- charts read from here instead of loading every transaction.
create view public.monthly_totals
with (security_invoker = true)
as
select
  t.user_id,
  date_trunc('month', t.occurred_on)::date as month,
  t.type,
  t.account_id,
  t.category_id,
  sum(t.amount_cents)::bigint as total_cents
from public.transactions t
where t.status = 'confirmed'
  and t.type in ('expense', 'income')
group by t.user_id, date_trunc('month', t.occurred_on)::date, t.type, t.account_id, t.category_id;

revoke all on public.monthly_totals from anon;
grant select on public.monthly_totals to authenticated;
