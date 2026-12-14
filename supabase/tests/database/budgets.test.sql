-- Monthly budgets: RLS, copy-forward and category limits.
-- Runs inside a transaction that is rolled back: it leaves no data behind.
-- Run: npx supabase test db --remote   (or without --remote on a local database)

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(14);

-- Two invented users. A trigger gives each one the default categories.
insert into auth.users (id, aud, role, email) values
  ('00000000-0000-4000-8000-00000000a101', 'authenticated', 'authenticated', 'pgtap-budget-1@example.invalid'),
  ('00000000-0000-4000-8000-00000000a102', 'authenticated', 'authenticated', 'pgtap-budget-2@example.invalid');

-- Expense colors must be unique per user: palette colors the defaults leave free.
insert into public.categories (id, user_id, name, kind, color, archived) values
  ('00000000-0000-4000-8000-00000000d101', '00000000-0000-4000-8000-00000000a101', 'Prueba gasto', 'expense', '#86c42d', false),
  ('00000000-0000-4000-8000-00000000d102', '00000000-0000-4000-8000-00000000a101', 'Prueba archivada', 'expense', '#1a588f', false),
  ('00000000-0000-4000-8000-00000000d103', '00000000-0000-4000-8000-00000000a101', 'Prueba ingreso', 'income', '#9196e2', false);

-- Act as user 1 through the API role.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000a101","role":"authenticated"}', true);

select is(
  public.ensure_budget_month('2026-10-01'),
  false,
  'without any earlier configuration nothing is created'
);

select lives_ok(
  $$ select public.save_budget_month(
       '2026-10-01', 20::smallint,
       '[{"name":"Sueldo","amount_cents":3000000},{"name":"Apoyo","amount_cents":500000}]',
       '[{"category_id":"00000000-0000-4000-8000-00000000d101","limit_cents":400000},
         {"category_id":"00000000-0000-4000-8000-00000000d102","limit_cents":100000}]') $$,
  'a month configuration can be saved'
);

select throws_ok(
  $$ select public.save_budget_month(
       '2026-10-01', 20::smallint, '[]',
       '[{"category_id":"00000000-0000-4000-8000-00000000d103","limit_cents":100000}]') $$,
  '23514',
  null,
  'a limit on an income category is rejected'
);

select throws_ok(
  $$ select public.save_budget_month('2026-10-01', 101::smallint, '[]', '[]') $$,
  '23514',
  null,
  'the savings percentage cannot pass 100'
);

-- Archive one category before the copy: its limit must not be carried over.
update public.categories set archived = true where id = '00000000-0000-4000-8000-00000000d102';

select is(
  public.ensure_budget_month('2026-12-01'),
  true,
  'a new month copies the latest earlier configuration, skipping the gap'
);

select results_eq(
  $$ select savings_pct::integer from public.budget_months where month = '2026-12-01' $$,
  $$ values (20) $$,
  'the savings percentage is copied'
);

select results_eq(
  $$ select name, amount_cents from public.budget_income_sources
     where month = '2026-12-01' order by sort_order $$,
  $$ values ('Sueldo'::text, 3000000::bigint), ('Apoyo'::text, 500000::bigint) $$,
  'the income sources are copied in order'
);

select results_eq(
  $$ select category_id from public.budget_category_limits where month = '2026-12-01' $$,
  $$ values ('00000000-0000-4000-8000-00000000d101'::uuid) $$,
  'limits are copied except on archived categories'
);

select is(
  public.ensure_budget_month('2026-12-01'),
  false,
  'calling it again does not touch an existing month'
);

-- Editing the new month leaves the earlier one alone.
select public.save_budget_month('2026-12-01', 30::smallint, '[{"name":"Sueldo","amount_cents":3200000}]', '[]');

select results_eq(
  $$ select savings_pct::integer, (select count(*)::integer from public.budget_income_sources s
                                    where s.month = '2026-10-01')
     from public.budget_months where month = '2026-10-01' $$,
  $$ values (20, 2) $$,
  'changing a month does not alter past months'
);

-- User 2 sees nothing of user 1 and cannot write rows for them.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000a102","role":"authenticated"}', true);

select is_empty(
  $$ select 1 from public.budget_months
     union all select 1 from public.budget_income_sources
     union all select 1 from public.budget_category_limits $$,
  'another user cannot read the budget'
);

select throws_ok(
  $$ insert into public.budget_months (user_id, month, savings_pct)
     values ('00000000-0000-4000-8000-00000000a101', '2027-01-01', 10) $$,
  '42501',
  null,
  'another user cannot write a budget for someone else'
);

select is(
  public.ensure_budget_month('2027-01-01'),
  false,
  'copy-forward never reads another user''s configuration'
);

select throws_ok(
  $$ select public.save_budget_month('2027-01-01', 10::smallint, '[]',
       '[{"category_id":"00000000-0000-4000-8000-00000000d101","limit_cents":100000}]') $$,
  '23514',
  null,
  'a limit cannot point to another user''s category (it is not visible to them)'
);

select * from finish();

rollback;
