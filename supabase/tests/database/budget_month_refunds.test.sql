-- Budget month for incomes, refund categories and the gasoline refund case.
-- Runs inside a transaction that is rolled back: it leaves no data behind.
-- Run: npx supabase test db --remote   (or without --remote on a local database)

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(19);

-- ---------------------------------------------------------------------------
-- effective_budget_month
-- ---------------------------------------------------------------------------

select is(effective_budget_month('income', '2026-12-26', null, false), '2026-12-01'::date,
  'an income 6 days before month end counts in its month');
select is(effective_budget_month('income', '2026-12-27', null, false), '2027-01-01'::date,
  'an income in the last 5 days counts for the next month');
select is(effective_budget_month('income', '2026-12-31', null, false), '2027-01-01'::date,
  'an income on the last day counts for the next month');
select is(effective_budget_month('income', '2027-02-24', null, false), '2027-03-01'::date,
  'a short month: the last 5 days of February start on the 24th');
select is(effective_budget_month('income', '2027-02-23', null, false), '2027-02-01'::date,
  'a short month: the 23rd of February still counts in February');
select is(effective_budget_month('income', '2026-12-29', null, true), '2026-12-01'::date,
  'a refund counts on its date');
select is(effective_budget_month('expense', '2026-12-31', null, false), '2026-12-01'::date,
  'an expense counts on its date');
select is(effective_budget_month('income', '2026-12-28', '2026-12-01', false), '2026-12-01'::date,
  'an explicit budget month wins over the automatic one');

-- ---------------------------------------------------------------------------
-- Invented user and accounts. A trigger gives the user the default categories.
-- ---------------------------------------------------------------------------

insert into auth.users (id, aud, role, email)
values ('00000000-0000-4000-8000-00000000a201', 'authenticated', 'authenticated', 'pgtap-refund@example.invalid');

insert into public.accounts (id, user_id, name, type, statement_day) values
  ('00000000-0000-4000-8000-00000000b201', '00000000-0000-4000-8000-00000000a201', 'Débito de prueba', 'debit', null),
  ('00000000-0000-4000-8000-00000000b202', '00000000-0000-4000-8000-00000000a201', 'TDC de prueba', 'credit', 4);

create temp table ids as
select
  (select id from public.categories where user_id = '00000000-0000-4000-8000-00000000a201'
     and kind = 'expense' and name = 'Gasolina') as gasolina,
  (select id from public.categories where user_id = '00000000-0000-4000-8000-00000000a201'
     and kind = 'income' and name = 'Reembolso') as reembolso,
  (select id from public.categories where user_id = '00000000-0000-4000-8000-00000000a201'
     and kind = 'income' and name = 'Sueldo') as sueldo;

select is(
  (select is_refund from public.categories where id = (select reembolso from ids)),
  true,
  'a new user gets "Reembolso" marked as refund'
);

select throws_ok(
  $$ update public.categories set is_refund = true where id = (select gasolina from ids) $$,
  '23514', null,
  'an expense category cannot be a refund category'
);

select throws_ok(
  $$ insert into public.transactions (user_id, type, amount_cents, occurred_on, account_id, category_id, budget_month)
     values ('00000000-0000-4000-8000-00000000a201', 'expense', 1000, '2026-12-10',
             '00000000-0000-4000-8000-00000000b202', (select gasolina from ids), '2027-01-01') $$,
  '23514', null,
  'an expense cannot have a budget month'
);

select throws_ok(
  $$ insert into public.transactions (user_id, type, amount_cents, occurred_on, account_id, category_id, budget_month)
     values ('00000000-0000-4000-8000-00000000a201', 'income', 1000, '2026-12-10',
             '00000000-0000-4000-8000-00000000b201', (select sueldo from ids), '2027-02-01') $$,
  '23514', null,
  'a budget month two months away is rejected'
);

-- Pending review so it does not count in the totals checked below.
select lives_ok(
  $$ insert into public.transactions (user_id, type, amount_cents, occurred_on, account_id, category_id, budget_month, status)
     values ('00000000-0000-4000-8000-00000000a201', 'income', 1000, '2026-12-10',
             '00000000-0000-4000-8000-00000000b201', (select sueldo from ids), '2027-01-01', 'pending_review') $$,
  'an income can count for the next month'
);

select throws_ok(
  $$ insert into public.transactions (user_id, type, amount_cents, occurred_on, account_id, category_id, refund_splits)
     values ('00000000-0000-4000-8000-00000000a201', 'income', 1000, '2026-12-10',
             '00000000-0000-4000-8000-00000000b201', (select sueldo from ids),
             jsonb_build_array(jsonb_build_object('category_id', (select gasolina from ids), 'amount_cents', 1000))) $$,
  '23514', null,
  'only a refund can be split into an expense category'
);

select throws_ok(
  $$ insert into public.transactions (user_id, type, amount_cents, occurred_on, account_id, category_id, refund_splits)
     values ('00000000-0000-4000-8000-00000000a201', 'income', 1000, '2026-12-10',
             '00000000-0000-4000-8000-00000000b201', (select reembolso from ids),
             jsonb_build_array(jsonb_build_object('category_id', (select sueldo from ids), 'amount_cents', 1000))) $$,
  '23514', null,
  'a refund can only be split into expense categories'
);

-- ---------------------------------------------------------------------------
-- Gasoline case: paid with the card, refunded into debit, card paid from debit.
-- ---------------------------------------------------------------------------

select lives_ok(
  $$ insert into public.transactions (user_id, type, amount_cents, occurred_on, account_id, to_account_id, category_id, refund_splits)
     values
       ('00000000-0000-4000-8000-00000000a201', 'expense', 100000, '2026-12-10',
        '00000000-0000-4000-8000-00000000b202', null, (select gasolina from ids), '[]'),
       ('00000000-0000-4000-8000-00000000a201', 'income', 100000, '2026-12-12',
        '00000000-0000-4000-8000-00000000b201', null, (select reembolso from ids),
        jsonb_build_array(jsonb_build_object('category_id', (select gasolina from ids), 'amount_cents', 100000))),
       ('00000000-0000-4000-8000-00000000a201', 'transfer', 100000, '2026-12-30',
        '00000000-0000-4000-8000-00000000b201', '00000000-0000-4000-8000-00000000b202', null, '[]') $$,
  'the gasoline case can be recorded'
);

select is(
  (select coalesce(sum(case type when 'expense' then total_cents when 'refund' then -total_cents end), 0)::bigint
   from public.monthly_totals
   where user_id = '00000000-0000-4000-8000-00000000a201' and month = '2026-12-01'
     and category_id = (select gasolina from ids)),
  0::bigint,
  'gasoline spending nets to zero in December'
);

select is(
  (select coalesce(sum(total_cents), 0)::bigint
   from public.monthly_totals
   where user_id = '00000000-0000-4000-8000-00000000a201' and month = '2026-12-01' and type = 'income'),
  0::bigint,
  'the refund is not counted as income'
);

select results_eq(
  $$ select account_id, balance_cents from public.account_balances
     where user_id = '00000000-0000-4000-8000-00000000a201' order by account_id $$,
  $$ values ('00000000-0000-4000-8000-00000000b201'::uuid, 0::bigint),
            ('00000000-0000-4000-8000-00000000b202'::uuid, 0::bigint) $$,
  'balances square: nothing owed on the card and debit back to its initial balance'
);

select * from finish();

rollback;
