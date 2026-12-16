-- People, debts and payments (phase 7). Runs inside a transaction that is
-- rolled back: it leaves no data behind. Names and amounts are invented.
-- Run: npx supabase test db --remote   (or the no-Docker method in CLAUDE.md)

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(61);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Named ids used across the file.
create temp table ctx (k text primary key, v uuid);
grant all on ctx to public;

create function pg_temp.id(p_key text) returns uuid
language sql stable as $$ select v from ctx where k = p_key $$;

-- Runs a statement and checks the deferred totals right away (they would
-- otherwise wait for a commit that never comes).
create function pg_temp.run(p_sql text) returns void
language plpgsql as $$
begin
  execute p_sql;
  set constraints all immediate;
  set constraints all deferred;
end;
$$;

-- ---------------------------------------------------------------------------
-- Invented users, accounts and categories. A trigger gives each user the
-- default categories, the system ones included.
-- ---------------------------------------------------------------------------

insert into auth.users (id, aud, role, email) values
  ('00000000-0000-4000-8000-00000000a701', 'authenticated', 'authenticated', 'pgtap-people@example.invalid'),
  ('00000000-0000-4000-8000-00000000a702', 'authenticated', 'authenticated', 'pgtap-people-other@example.invalid');

insert into public.accounts (id, user_id, name, type, statement_day) values
  ('00000000-0000-4000-8000-00000000b701', '00000000-0000-4000-8000-00000000a701', 'Débito de prueba', 'debit', null);

select is(
  (select count(*) from public.categories
   where user_id = '00000000-0000-4000-8000-00000000a701' and role is not null),
  3::bigint,
  'a new user gets the three system categories'
);

-- Backfill: a user who already had an archived, fixed "Préstamos" of their own.
delete from public.categories
where user_id = '00000000-0000-4000-8000-00000000a702' and role = 'loans';
insert into public.categories (user_id, kind, name, is_fixed, archived)
values ('00000000-0000-4000-8000-00000000a702', 'expense', 'Préstamos', true, true);
select public.ensure_system_categories('00000000-0000-4000-8000-00000000a702');

select is(
  (select count(*) from public.categories
   where user_id = '00000000-0000-4000-8000-00000000a702' and kind = 'expense' and name = 'Préstamos'),
  1::bigint,
  'the backfill does not duplicate an existing "Préstamos"'
);

select is(
  (select (role, is_fixed, archived)::text from public.categories
   where user_id = '00000000-0000-4000-8000-00000000a702' and kind = 'expense' and name = 'Préstamos'),
  '(loans,f,f)',
  'the existing "Préstamos" takes the role and stops being fixed or archived'
);

insert into ctx
select 'comida', id from public.categories
where user_id = '00000000-0000-4000-8000-00000000a701' and kind = 'expense' and name = 'Comida'
union all
select 'casa', id from public.categories
where user_id = '00000000-0000-4000-8000-00000000a701' and kind = 'expense' and name = 'Casa'
union all
select 'reembolso', id from public.categories
where user_id = '00000000-0000-4000-8000-00000000a701' and kind = 'income' and name = 'Reembolso'
union all
select 'sueldo', id from public.categories
where user_id = '00000000-0000-4000-8000-00000000a701' and kind = 'income' and name = 'Sueldo'
union all
select 'prestamos', id from public.categories
where user_id = '00000000-0000-4000-8000-00000000a701' and kind = 'expense' and role = 'loans'
union all
select 'cobro', id from public.categories
where user_id = '00000000-0000-4000-8000-00000000a701' and kind = 'income' and role = 'debt_settlement'
union all
select 'pago', id from public.categories
where user_id = '00000000-0000-4000-8000-00000000a701' and kind = 'expense' and role = 'debt_settlement'
union all
select 'debit', '00000000-0000-4000-8000-00000000b701'::uuid;

-- A movement as save_transaction expects it.
create function pg_temp.tx(
  p_type text, p_cents bigint, p_category text, p_on date default '2026-12-10',
  p_splits jsonb default '[]'
) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'type', p_type, 'amount_cents', p_cents, 'occurred_on', p_on,
    'account_id', pg_temp.id('debit'), 'to_account_id', null,
    'category_id', pg_temp.id(p_category), 'description', 'Prueba', 'note', null,
    'budget_month', null, 'refund_splits', p_splits
  )
$$;

create function pg_temp.split(p_category text, p_cents bigint) returns jsonb
language sql stable as $$
  select jsonb_build_array(jsonb_build_object('category_id', pg_temp.id(p_category), 'amount_cents', p_cents))
$$;

create function pg_temp.share(p_person text, p_cents bigint) returns jsonb
language sql stable as $$
  select jsonb_build_object('person_id', pg_temp.id(p_person), 'amount_cents', p_cents)
$$;

create function pg_temp.pay(p_debt text, p_cents bigint) returns jsonb
language sql stable as $$
  select jsonb_build_array(jsonb_build_object('debt_id', pg_temp.id(p_debt), 'amount_cents', p_cents))
$$;

-- The rest runs as user 1, like the app.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000a701","role":"authenticated"}', true);

-- ---------------------------------------------------------------------------
-- System categories are the system's
-- ---------------------------------------------------------------------------

select throws_ok(
  $$ update public.categories set role = 'loans' where id = pg_temp.id('casa') $$,
  '23514', null,
  'a user cannot give a category a role'
);

select throws_ok(
  $$ delete from public.categories where id = pg_temp.id('pago') $$,
  '23503', null,
  'a user cannot delete a system category'
);

select lives_ok(
  $$ update public.categories set name = 'Lo que presto' where id = pg_temp.id('prestamos') $$,
  'a system category can be renamed'
);

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------

with x as (
  insert into public.people (name) values ('Persona Uno') returning id
)
insert into ctx select 'ana', id from x;
with x as (
  insert into public.people (name) values ('Persona Dos') returning id
)
insert into ctx select 'beto', id from x;

select throws_ok(
  $$ insert into public.people (name) values ('  persona uno ') $$,
  '23505', null,
  'two people cannot share a name'
);

-- ---------------------------------------------------------------------------
-- Shares of an expense
-- ---------------------------------------------------------------------------

select lives_ok(
  $$ select pg_temp.run($q$
       insert into ctx select 'dinner', public.save_transaction(
         null, pg_temp.tx('expense', 90000, 'comida'),
         jsonb_build_array(pg_temp.share('ana', 30000), pg_temp.share('beto', 20000)))
     $q$) $$,
  'an expense and who owes part of it are saved in one write'
);

select is(
  (select count(*) from public.debts where transaction_id = pg_temp.id('dinner')
     and direction = 'owed_to_me' and occurred_on = '2026-12-10'),
  2::bigint,
  'each person gets a share dated like the expense'
);

insert into ctx
select 'ana_share', id from public.debts
where transaction_id = pg_temp.id('dinner') and person_id = pg_temp.id('ana');
insert into ctx
select 'beto_share', id from public.debts
where transaction_id = pg_temp.id('dinner') and person_id = pg_temp.id('beto');

select throws_ok(
  $$ select pg_temp.run($q$
       select public.save_transaction(null, pg_temp.tx('expense', 10000, 'comida'),
         jsonb_build_array(pg_temp.share('ana', 15000)))
     $q$) $$,
  '23514', null,
  'people cannot owe more than the expense'
);

insert into ctx
select 'salary', public.save_transaction(null, pg_temp.tx('income', 500000, 'sueldo'));

select throws_ok(
  $$ insert into public.debts (person_id, direction, amount_cents, transaction_id)
     values (pg_temp.id('ana'), 'owed_to_me', 100, pg_temp.id('salary')) $$,
  '23514', null,
  'a share cannot belong to an income'
);

insert into ctx
select 'pending_expense', public.save_transaction(
  null, pg_temp.tx('expense', 5000, 'comida') || '{"status":"pending_review"}');

select throws_ok(
  $$ insert into public.debts (person_id, direction, amount_cents, transaction_id)
     values (pg_temp.id('ana'), 'owed_to_me', 100, pg_temp.id('pending_expense')) $$,
  '23514', null,
  'a share cannot belong to an expense still in review'
);

-- ---------------------------------------------------------------------------
-- Payments of a shared expense: a refund split to its category
-- ---------------------------------------------------------------------------

select lives_ok(
  $$ select pg_temp.run($q$
       insert into ctx select 'ana_payment', public.save_transaction(
         null, pg_temp.tx('income', 10000, 'reembolso', '2027-01-05', pg_temp.split('comida', 10000)),
         null, pg_temp.pay('ana_share', 10000))
     $q$) $$,
  'a refund pays part of a share'
);

select is(
  (select (paid_cents, pending_cents)::text from public.debt_balances where id = pg_temp.id('ana_share')),
  '(10000,20000)',
  'debt_balances shows what was paid and what is pending'
);

select is(
  (select owed_to_me_cents from public.person_balances where person_id = pg_temp.id('ana')),
  20000::bigint,
  'person_balances adds up what the person still owes'
);

select throws_ok(
  $$ select pg_temp.run($q$
       select public.save_transaction(
         null, pg_temp.tx('income', 50000, 'reembolso', '2027-01-06', pg_temp.split('comida', 50000)),
         null, pg_temp.pay('ana_share', 50000))
     $q$) $$,
  '23514', null,
  'a debt cannot be paid more than its amount'
);

select throws_ok(
  $$ select public.save_transaction(
       null, pg_temp.tx('income', 5000, 'sueldo', '2027-01-06'), null, pg_temp.pay('ana_share', 5000)) $$,
  '23514', null,
  'a share is paid by a refund, not by a regular income'
);

select throws_ok(
  $$ select public.save_transaction(
       null, pg_temp.tx('expense', 5000, 'comida', '2027-01-06'), null, pg_temp.pay('ana_share', 5000)) $$,
  '23514', null,
  'a debt owed to you is not paid by an expense'
);

select throws_ok(
  $$ select pg_temp.run($q$
       select public.save_transaction(
         null, pg_temp.tx('income', 5000, 'reembolso', '2027-01-06', pg_temp.split('comida', 5000)),
         null, pg_temp.pay('ana_share', 6000))
     $q$) $$,
  '23514', null,
  'a movement cannot pay more than its amount'
);

-- ---------------------------------------------------------------------------
-- A debt noted without a movement: its payment is a "Cobro de deuda"
-- ---------------------------------------------------------------------------

with x as (
  insert into public.debts (person_id, direction, amount_cents, description, occurred_on)
  values (pg_temp.id('beto'), 'owed_to_me', 40000, 'Préstamo de antes', '2026-11-01')
  returning id
)
insert into ctx select 'old_loan', id from x;

select throws_ok(
  $$ select public.save_transaction(
       null, pg_temp.tx('income', 40000, 'reembolso'), null, pg_temp.pay('old_loan', 40000)) $$,
  '23514', null,
  'a debt without a movement is not paid by a refund'
);

select lives_ok(
  $$ select pg_temp.run($q$
       insert into ctx select 'old_loan_payment', public.save_transaction(
         null, pg_temp.tx('income', 40000, 'cobro'), null, pg_temp.pay('old_loan', 40000))
     $q$) $$,
  'a debt without a movement is paid by a "Cobro de deuda"'
);

-- ---------------------------------------------------------------------------
-- What you owe: "un gasto mío" or "me prestaron dinero"
-- ---------------------------------------------------------------------------

select throws_ok(
  $$ insert into public.debts (person_id, direction, amount_cents)
     values (pg_temp.id('ana'), 'i_owe', 25000) $$,
  '23514', null,
  'a debt you owe needs to say what it was'
);

select throws_ok(
  $$ insert into public.debts (person_id, direction, i_owe_kind, amount_cents)
     values (pg_temp.id('ana'), 'i_owe', 'expense', 25000) $$,
  '23514', null,
  '"un gasto mío" needs a category'
);

select throws_ok(
  $$ insert into public.debts (person_id, direction, i_owe_kind, amount_cents, category_id)
     values (pg_temp.id('ana'), 'i_owe', 'borrowed', 25000, pg_temp.id('comida')) $$,
  '23514', null,
  '"me prestaron dinero" has no category'
);

select throws_ok(
  $$ insert into public.debts (person_id, direction, i_owe_kind, amount_cents, category_id)
     values (pg_temp.id('ana'), 'i_owe', 'expense', 25000, pg_temp.id('pago')) $$,
  '23514', null,
  '"un gasto mío" counts in a regular expense category'
);

with x as (
  insert into public.debts (person_id, direction, i_owe_kind, amount_cents, category_id)
  values (pg_temp.id('ana'), 'i_owe', 'expense', 25000, pg_temp.id('comida'))
  returning id
)
insert into ctx select 'i_owe_dinner', id from x;
with x as (
  insert into public.debts (person_id, direction, i_owe_kind, amount_cents)
  values (pg_temp.id('ana'), 'i_owe', 'borrowed', 30000)
  returning id
)
insert into ctx select 'i_borrowed', id from x;

select is(
  (select i_owe_cents from public.person_balances where person_id = pg_temp.id('ana')),
  55000::bigint,
  'person_balances adds up what you owe the person'
);

select throws_ok(
  $$ select public.save_transaction(
       null, pg_temp.tx('expense', 25000, 'pago'), null, pg_temp.pay('i_owe_dinner', 25000)) $$,
  '23514', null,
  '"un gasto mío" is not paid with "Pago de deuda"'
);

select lives_ok(
  $$ select pg_temp.run($q$
       select public.save_transaction(
         null, pg_temp.tx('expense', 25000, 'comida'), null, pg_temp.pay('i_owe_dinner', 25000))
     $q$) $$,
  '"un gasto mío" is paid by an expense in a regular category'
);

select throws_ok(
  $$ select public.save_transaction(
       null, pg_temp.tx('expense', 30000, 'comida'), null, pg_temp.pay('i_borrowed', 30000)) $$,
  '23514', null,
  '"me prestaron dinero" is not paid by a regular expense'
);

select lives_ok(
  $$ select pg_temp.run($q$
       select public.save_transaction(
         null, pg_temp.tx('expense', 10000, 'pago'), null, pg_temp.pay('i_borrowed', 10000))
     $q$) $$,
  '"me prestaron dinero" is paid with "Pago de deuda", also in parts'
);

select is(
  (select i_owe_cents from public.person_balances where person_id = pg_temp.id('ana')),
  20000::bigint,
  'what you owe goes down with each payment'
);

-- ---------------------------------------------------------------------------
-- monthly_totals
-- ---------------------------------------------------------------------------

select is_empty(
  $$ select 1 from public.monthly_totals
     where category_id in (pg_temp.id('cobro'), pg_temp.id('pago')) $$,
  '"Cobro de deuda" and "Pago de deuda" are left out of the budget'
);

select is(
  (select sum(total_cents)::bigint from public.monthly_totals
   where type = 'income' and month = '2026-12-01'),
  500000::bigint,
  'collecting a debt without a movement is not income: December only has the salary'
);

-- A loan in December, paid back in January.
select lives_ok(
  $$ select pg_temp.run($q$
       insert into ctx select 'loan', public.save_transaction(
         null, pg_temp.tx('expense', 100000, 'prestamos', '2026-12-20'),
         jsonb_build_array(pg_temp.share('beto', 100000)))
     $q$) $$,
  'a loan is an expense in "Préstamos" that the person owes in full'
);

insert into ctx
select 'loan_debt', id from public.debts where transaction_id = pg_temp.id('loan');

select lives_ok(
  $$ select pg_temp.run($q$
       select public.save_transaction(
         null, pg_temp.tx('income', 100000, 'reembolso', '2027-01-03', pg_temp.split('prestamos', 100000)),
         null, pg_temp.pay('loan_debt', 100000))
     $q$) $$,
  'paying the loan back is a refund split to "Préstamos"'
);

select results_eq(
  $$ select month::text, type, total_cents from public.monthly_totals
     where category_id = pg_temp.id('prestamos') order by month $$,
  $$ values ('2026-12-01', 'expense', 100000::bigint), ('2027-01-01', 'refund', 100000::bigint) $$,
  'the loan counts in December and its payment covers it in January'
);

-- ---------------------------------------------------------------------------
-- Changing and deleting movements
-- ---------------------------------------------------------------------------

select throws_ok(
  $$ update public.transactions set type = 'income', category_id = pg_temp.id('sueldo')
     where id = pg_temp.id('dinner') $$,
  '23514', null,
  'an expense with shares stays an expense'
);

select throws_ok(
  $$ update public.transactions set status = 'discarded' where id = pg_temp.id('ana_payment') $$,
  '23514', null,
  'a payment stays confirmed'
);

select throws_ok(
  $$ update public.transactions set category_id = pg_temp.id('sueldo'), refund_splits = '[]'
     where id = pg_temp.id('ana_payment') $$,
  '23514', null,
  'a payment keeps a category of its class'
);

select throws_ok(
  $$ delete from public.transactions where id = pg_temp.id('dinner') $$,
  '23503', null,
  'an expense whose shares have payments cannot be deleted'
);

insert into ctx
select 'unpaid', public.save_transaction(
  null, pg_temp.tx('expense', 6000, 'comida'), jsonb_build_array(pg_temp.share('ana', 2000)));
delete from public.transactions where id = pg_temp.id('unpaid');

select is(
  (select count(*) from public.debts where transaction_id = pg_temp.id('unpaid')),
  0::bigint,
  'unpaid shares are deleted with their expense'
);

select throws_ok(
  $$ delete from public.debts where id = pg_temp.id('ana_share') $$,
  '23503', null,
  'a debt with payments cannot be deleted'
);

-- ---------------------------------------------------------------------------
-- save_transaction: editing amounts and shares together
-- ---------------------------------------------------------------------------

select lives_ok(
  $$ select pg_temp.run($q$
       select public.save_transaction(pg_temp.id('dinner'), pg_temp.tx('expense', 40000, 'comida'),
         jsonb_build_array(pg_temp.share('ana', 25000), pg_temp.share('beto', 15000)))
     $q$) $$,
  'an expense and its shares can go down in the same save'
);

select throws_ok(
  $$ select pg_temp.run($q$
       select public.save_transaction(pg_temp.id('dinner'), pg_temp.tx('expense', 40000, 'comida'),
         jsonb_build_array(pg_temp.share('ana', 5000), pg_temp.share('beto', 15000)))
     $q$) $$,
  '23514', null,
  'a share cannot go below what was already paid'
);

select throws_ok(
  $$ select public.save_transaction(pg_temp.id('dinner'), pg_temp.tx('expense', 40000, 'comida'),
       jsonb_build_array(pg_temp.share('beto', 15000))) $$,
  '23503', null,
  'a share with payments cannot be removed'
);

select lives_ok(
  $$ select pg_temp.run($q$
       select public.save_transaction(pg_temp.id('dinner'), pg_temp.tx('expense', 40000, 'comida'),
         jsonb_build_array(pg_temp.share('ana', 25000)))
     $q$) $$,
  'a share without payments can be removed'
);

insert into ctx
select 'was_shared', public.save_transaction(
  null, pg_temp.tx('expense', 8000, 'comida'), jsonb_build_array(pg_temp.share('beto', 3000)));

select lives_ok(
  $$ select pg_temp.run($q$
       select public.save_transaction(pg_temp.id('was_shared'), pg_temp.tx('income', 8000, 'sueldo'), '[]')
     $q$) $$,
  'an expense that stops being shared can change type in the same save'
);

-- Deleting the payment opens the debt again.
delete from public.transactions where id = pg_temp.id('ana_payment');

select is(
  (select pending_cents from public.debt_balances where id = pg_temp.id('ana_share')),
  25000::bigint,
  'deleting a payment opens the debt again'
);

-- ---------------------------------------------------------------------------
-- Confirming from review and remembering the sender
-- ---------------------------------------------------------------------------

with x as (
  insert into public.transactions (type, amount_cents, occurred_on, account_id, status, source, merchant)
  values ('income', 5000, '2027-01-08', pg_temp.id('debit'), 'pending_review', 'gmail', ' REMITENTE DE PRUEBA ')
  returning id
)
insert into ctx select 'spei', id from x;

select lives_ok(
  $$ select pg_temp.run($q$
       select public.save_transaction(pg_temp.id('spei'),
         jsonb_build_object('status', 'confirmed', 'amount_cents', 5000,
           'category_id', pg_temp.id('reembolso'), 'budget_month', null,
           'refund_splits', pg_temp.split('comida', 5000)),
         null, pg_temp.pay('ana_share', 5000), 'pending_review', true)
     $q$) $$,
  'a reviewed SPEI is confirmed and linked to a debt in one write'
);

select is(
  (select person_id from public.person_senders where sender_key = 'remitente de prueba'),
  pg_temp.id('ana'),
  'the sender is remembered for that person'
);

select throws_ok(
  $$ select public.save_transaction(pg_temp.id('spei'), '{"status":"confirmed"}', null, null, 'pending_review') $$,
  'P0002', null,
  'a movement that is no longer in review is not confirmed again'
);

-- Persona Dos pays a debt noted without a movement from the same sender.
with x as (
  insert into public.debts (person_id, direction, amount_cents, description)
  values (pg_temp.id('beto'), 'owed_to_me', 4000, 'Nota de prueba')
  returning id
)
insert into ctx select 'beto_note', id from x;
with x as (
  insert into public.transactions (type, amount_cents, occurred_on, account_id, category_id, merchant)
  values ('income', 4000, '2027-01-09', pg_temp.id('debit'), pg_temp.id('cobro'), 'remitente de prueba')
  returning id
)
insert into ctx select 'spei2', id from x;
select pg_temp.run($q$
  select public.save_transaction(pg_temp.id('spei2'), '{}', null, pg_temp.pay('beto_note', 4000))
$q$);

select is(
  (select person_id from public.person_senders where sender_key = 'remitente de prueba'),
  pg_temp.id('ana'),
  'without asking, a link does not remember the sender'
);

select pg_temp.run($q$
  select public.save_transaction(pg_temp.id('spei2'), '{}', null, pg_temp.pay('beto_note', 4000), null, true)
$q$);

select is(
  (select array_agg(person_id) from public.person_senders where sender_key = 'remitente de prueba'),
  array[pg_temp.id('beto')],
  'remembering a sender for another person replaces the first one'
);

-- sender_other_movements: the movements of a sender that pay no debt.
select is(
  public.sender_other_movements('remitente de prueba'),
  0,
  'a sender whose movements all pay debts has no other movements'
);

insert into public.transactions (type, amount_cents, occurred_on, account_id, category_id, merchant)
values ('income', 90000, '2027-01-10', pg_temp.id('debit'), pg_temp.id('sueldo'), 'Remitente de prueba  ');
insert into public.transactions (type, amount_cents, occurred_on, account_id, status, source, merchant)
values ('income', 90000, '2027-01-11', pg_temp.id('debit'), 'pending_review', 'gmail', 'remitente de prueba');

select is(
  public.sender_other_movements('remitente de prueba'),
  1,
  'a confirmed movement of the sender that pays no debt counts; one in review does not'
);

select is(
  public.sender_other_movements('remitente de prueba',
    (select id from public.transactions where merchant = 'Remitente de prueba  ')),
  0,
  'the movement being linked does not count'
);

-- ---------------------------------------------------------------------------
-- RLS: user 2 sees and touches nothing of user 1
-- ---------------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000a702","role":"authenticated"}', true);

select is_empty(
  $$ select id from public.people
     union all select person_id from public.person_senders
     union all select id from public.debts
     union all select id from public.debt_payments
     union all select id from public.debt_balances
     union all select person_id from public.person_balances $$,
  'another user cannot read people, senders, debts, payments or balances'
);

select throws_ok(
  $$ insert into public.debts (person_id, direction, amount_cents)
     values (pg_temp.id('ana'), 'owed_to_me', 100) $$,
  '23503', null,
  'another user cannot note a debt for someone else''s person'
);

select throws_ok(
  $$ select public.save_transaction(pg_temp.id('dinner'), '{"amount_cents": 1}') $$,
  'P0002', null,
  'another user cannot change someone else''s movement'
);

select is(
  (select count(*) from public.debts where person_id = pg_temp.id('ana')),
  0::bigint,
  'and cannot see their debts through a person id'
);

select is(
  public.sender_other_movements('remitente de prueba'),
  0,
  'another user does not count someone else''s movements of a sender'
);

select * from finish();

rollback;
