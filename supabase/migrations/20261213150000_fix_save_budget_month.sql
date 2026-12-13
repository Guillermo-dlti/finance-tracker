-- Fix save_budget_month: WITH ORDINALITY cannot be combined with a column
-- definition list on jsonb_to_recordset; the definition goes inside ROWS FROM.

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
  from rows from (
    jsonb_to_recordset(coalesce(p_sources, '[]'::jsonb)) as (name text, amount_cents bigint)
  ) with ordinality as s(name, amount_cents, ord);

  insert into public.budget_category_limits (user_id, month, category_id, limit_cents)
  select v_user, v_month, l.category_id, l.limit_cents
  from jsonb_to_recordset(coalesce(p_limits, '[]'::jsonb))
    as l(category_id uuid, limit_cents bigint);
end;
$$;
