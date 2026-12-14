-- Fixed categories, refunds split across expense categories and ignored emails.
-- Runs inside a transaction that is rolled back: it leaves no data behind.
-- Run: npx supabase test db --remote   (or without --remote on a local database)

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(22);

-- ---------------------------------------------------------------------------
-- Invented users and accounts. A trigger gives each user the default categories.
-- ---------------------------------------------------------------------------

insert into auth.users (id, aud, role, email) values
  ('00000000-0000-4000-8000-00000000a301', 'authenticated', 'authenticated', 'pgtap-split@example.invalid'),
  ('00000000-0000-4000-8000-00000000a302', 'authenticated', 'authenticated', 'pgtap-other@example.invalid');

insert into public.accounts (id, user_id, name, type, statement_day) values
  ('00000000-0000-4000-8000-00000000b301', '00000000-0000-4000-8000-00000000a301', 'Débito de prueba', 'debit', null),
  ('00000000-0000-4000-8000-00000000b302', '00000000-0000-4000-8000-00000000a301', 'TDC de prueba', 'credit', 4);

-- Expense colors must be unique per user: palette colors the defaults leave free.
insert into public.categories (id, user_id, kind, name, color) values
  ('00000000-0000-4000-8000-00000000c301', '00000000-0000-4000-8000-00000000a301', 'expense', 'Gimnasio de prueba', '#86c42d'),
  ('00000000-0000-4000-8000-00000000c302', '00000000-0000-4000-8000-00000000a301', 'expense', 'Sin usar', '#1a588f');

create temp table ids as
select
  '00000000-0000-4000-8000-00000000c301'::uuid as gym,
  '00000000-0000-4000-8000-00000000c302'::uuid as unused,
  (select id from public.categories where user_id = '00000000-0000-4000-8000-00000000a301'
     and kind = 'expense' and name = 'Entretenimiento') as fun,
  (select id from public.categories where user_id = '00000000-0000-4000-8000-00000000a301'
     and kind = 'expense' and name = 'Casa') as casa,
  (select id from public.categories where user_id = '00000000-0000-4000-8000-00000000a301'
     and kind = 'income' and name = 'Reembolso') as reembolso,
  (select id from public.categories where user_id = '00000000-0000-4000-8000-00000000a301'
     and kind = 'income' and name = 'Sueldo') as sueldo,
  (select id from public.categories where user_id = '00000000-0000-4000-8000-00000000a302'
     and kind = 'expense' and name = 'Entretenimiento') as other_user_fun;

-- Builds a split item.
create function pg_temp.split(p_category uuid, p_cents numeric) returns jsonb
language sql as $$ select jsonb_build_object('category_id', p_category, 'amount_cents', p_cents) $$;

-- Inserts a confirmed December refund into debit.
create function pg_temp.refund(p_cents bigint, p_splits jsonb) returns void
language sql as $$
  insert into public.transactions (user_id, type, amount_cents, occurred_on, account_id, category_id, refund_splits)
  values ('00000000-0000-4000-8000-00000000a301', 'income', p_cents, '2026-12-12',
          '00000000-0000-4000-8000-00000000b301', (select reembolso from ids), p_splits)
$$;

-- ---------------------------------------------------------------------------
-- categories.is_fixed
-- ---------------------------------------------------------------------------

select lives_ok(
  $$ update public.categories set is_fixed = true where id = (select casa from ids) $$,
  'an expense category can be fixed'
);

select throws_ok(
  $$ update public.categories set is_fixed = true where id = (select sueldo from ids) $$,
  '23514', null,
  'an income category cannot be fixed'
);

-- ---------------------------------------------------------------------------
-- refund_splits: valid splits
-- ---------------------------------------------------------------------------

select lives_ok(
  $$ select pg_temp.refund(150000, jsonb_build_array(
       pg_temp.split((select gym from ids), 74800),
       pg_temp.split((select fun from ids), 75200))) $$,
  'a refund of 1,500 can be split into 748 + 752'
);

select lives_ok(
  $$ select pg_temp.refund(50000, jsonb_build_array(pg_temp.split((select fun from ids), 20000))) $$,
  'a refund can be split only in part'
);

select lives_ok(
  $$ select pg_temp.refund(10000, '[]') $$,
  'a refund can have no split'
);

-- ---------------------------------------------------------------------------
-- refund_splits: invalid splits
-- ---------------------------------------------------------------------------

select throws_ok(
  $$ select pg_temp.refund(10000, jsonb_build_array(
       pg_temp.split((select gym from ids), 6000),
       pg_temp.split((select fun from ids), 5000))) $$,
  '23514', null,
  'the split cannot be more than the refund'
);

select throws_ok(
  $$ select pg_temp.refund(10000, jsonb_build_array(pg_temp.split((select gym from ids), 0))) $$,
  '23514', null,
  'a split amount must be positive'
);

select throws_ok(
  $$ select pg_temp.refund(10000, jsonb_build_array(pg_temp.split((select gym from ids), 12.5))) $$,
  '23514', null,
  'a split amount must be whole cents'
);

select throws_ok(
  $$ select pg_temp.refund(10000, jsonb_build_array(
       pg_temp.split((select gym from ids), 1000),
       pg_temp.split((select gym from ids), 2000))) $$,
  '23514', null,
  'a category cannot appear twice in a split'
);

select throws_ok(
  $$ select pg_temp.refund(10000, jsonb_build_array(pg_temp.split((select sueldo from ids), 1000))) $$,
  '23514', null,
  'a refund cannot be split into an income category'
);

select throws_ok(
  $$ select pg_temp.refund(10000, jsonb_build_array(pg_temp.split((select other_user_fun from ids), 1000))) $$,
  '23503', null,
  'a refund cannot be split into a category of another user'
);

select throws_ok(
  $$ select pg_temp.refund(10000, jsonb_build_array(jsonb_build_object('category_id', (select gym from ids)))) $$,
  '23514', null,
  'a split item needs an amount'
);

select throws_ok(
  $$ insert into public.transactions (user_id, type, amount_cents, occurred_on, account_id, category_id, refund_splits)
     values ('00000000-0000-4000-8000-00000000a301', 'expense', 1000, '2026-12-12',
             '00000000-0000-4000-8000-00000000b302', (select fun from ids),
             jsonb_build_array(pg_temp.split((select gym from ids), 1000))) $$,
  '23514', null,
  'an expense cannot carry a refund split'
);

select throws_ok(
  $$ insert into public.transactions (user_id, type, amount_cents, occurred_on, account_id, category_id, status, refund_splits)
     values ('00000000-0000-4000-8000-00000000a301', 'income', null, '2026-12-12',
             '00000000-0000-4000-8000-00000000b301', (select reembolso from ids), 'pending_review',
             jsonb_build_array(pg_temp.split((select gym from ids), 1000))) $$,
  '23514', null,
  'a refund without an amount cannot be split'
);

select throws_ok(
  $$ update public.transactions set amount_cents = 1000
     where user_id = '00000000-0000-4000-8000-00000000a301' and amount_cents = 150000 $$,
  '23514', null,
  'lowering a refund below its split fails'
);

-- ---------------------------------------------------------------------------
-- monthly_totals: one refund row per split category plus the unassigned part
-- ---------------------------------------------------------------------------

-- Gross expense to compare with.
insert into public.transactions (user_id, type, amount_cents, occurred_on, account_id, category_id)
values ('00000000-0000-4000-8000-00000000a301', 'expense', 90000, '2026-12-05',
        '00000000-0000-4000-8000-00000000b302', (select fun from ids));

select results_eq(
  $$ select type, category_id, total_cents from public.monthly_totals
     where user_id = '00000000-0000-4000-8000-00000000a301' and month = '2026-12-01'
     order by type, total_cents $$,
  $$ values ('expense'::text, (select fun from ids), 90000::bigint),
            ('refund', null::uuid, 40000::bigint),
            ('refund', (select gym from ids), 74800::bigint),
            ('refund', (select fun from ids), 95200::bigint) $$,
  'refunds come out per split category (748 gym, 752 + 200 fun) and unassigned (300 + 100)'
);

select is(
  (select sum(total_cents)::bigint from public.monthly_totals
   where user_id = '00000000-0000-4000-8000-00000000a301' and month = '2026-12-01' and type = 'refund'),
  210000::bigint,
  'split and unassigned refunds add up to all refunds of the month'
);

-- ---------------------------------------------------------------------------
-- Deleting categories used in a split
-- ---------------------------------------------------------------------------

select throws_ok(
  $$ delete from public.categories where id = (select gym from ids) $$,
  '23503', null,
  'a category used only in a refund split cannot be deleted'
);

select lives_ok(
  $$ delete from public.categories where id = (select unused from ids) $$,
  'a category that is not used can be deleted'
);

-- ---------------------------------------------------------------------------
-- email_imports: ignored
-- ---------------------------------------------------------------------------

select lives_ok(
  $$ insert into public.email_imports (user_id, message_id, subject, status, resolved)
     values ('00000000-0000-4000-8000-00000000a301', 'pgtap-ignored-1', 'Aviso de prueba', 'ignored', true) $$,
  'an email can be logged as ignored'
);

select throws_ok(
  $$ insert into public.email_imports (user_id, message_id, subject, status, body, resolved)
     values ('00000000-0000-4000-8000-00000000a301', 'pgtap-ignored-2', 'Aviso de prueba', 'ignored', 'texto', true) $$,
  '23514', null,
  'an ignored email does not keep its body'
);

-- ---------------------------------------------------------------------------
-- Deleting the whole user still cascades
-- ---------------------------------------------------------------------------

select lives_ok(
  $$ delete from auth.users where id = '00000000-0000-4000-8000-00000000a301' $$,
  'deleting a user with refund splits removes everything'
);

select * from finish();

rollback;
