-- One payment for several debts, with money left over (income_parts). Runs
-- inside a transaction that is rolled back: it leaves no data behind. Names
-- and amounts are invented.
-- Run: npx supabase test db --remote   (or the no-Docker method in CLAUDE.md)

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(30);

create temp table ctx (k text primary key, v uuid);
grant all on ctx to public;

create function pg_temp.id(p_key text) returns uuid
language sql stable as $$ select v from ctx where k = p_key $$;

-- Runs a statement and checks the deferred totals right away.
create function pg_temp.run(p_sql text) returns void
language plpgsql as $$
begin
  execute p_sql;
  set constraints all immediate;
  set constraints all deferred;
end;
$$;

insert into auth.users (id, aud, role, email) values
  ('00000000-0000-4000-8000-00000000a901', 'authenticated', 'authenticated', 'pgtap-parts@example.invalid'),
  ('00000000-0000-4000-8000-00000000a902', 'authenticated', 'authenticated', 'pgtap-parts-other@example.invalid');

insert into public.accounts (id, user_id, name, type) values
  ('00000000-0000-4000-8000-00000000b901', '00000000-0000-4000-8000-00000000a901', 'Débito de prueba', 'debit');
insert into ctx values ('debit', '00000000-0000-4000-8000-00000000b901');

insert into ctx
select case
    when role = 'debt_settlement' and kind = 'income' then 'cobro'
    when name = 'Otros ingresos' then 'otros'
    else lower(name)
  end, id
from public.categories
where user_id = '00000000-0000-4000-8000-00000000a901'
  and (name in ('Comida', 'Casa', 'Reembolso', 'Sueldo', 'Otros ingresos')
       or (role = 'debt_settlement' and kind = 'income'));
insert into ctx
select 'ajena', id from public.categories
where user_id = '00000000-0000-4000-8000-00000000a902' and name = 'Sueldo';

create function pg_temp.tx(
  p_type text, p_cents bigint, p_category text, p_on date, p_splits jsonb default '[]'
) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'type', p_type, 'amount_cents', p_cents, 'occurred_on', p_on,
    'account_id', pg_temp.id('debit'), 'to_account_id', null,
    'category_id', pg_temp.id(p_category), 'description', 'Prueba', 'note', null,
    'budget_month', null, 'refund_splits', p_splits
  )
$$;

-- One item of refund_splits or income_parts, and of the payments.
create function pg_temp.part(p_category text, p_cents bigint, p_month text default null) returns jsonb
language sql stable as $$
  select jsonb_build_object('category_id', pg_temp.id(p_category), 'amount_cents', p_cents)
    || case when p_month is null then '{}'::jsonb else jsonb_build_object('budget_month', p_month) end
$$;
create function pg_temp.pay(p_debt text, p_cents bigint) returns jsonb
language sql stable as $$
  select jsonb_build_object('debt_id', pg_temp.id(p_debt), 'amount_cents', p_cents)
$$;
create function pg_temp.pending(p_debt text) returns bigint
language sql stable as $$ select pending_cents from public.debt_balances where id = pg_temp.id(p_debt) $$;

-- The month as "type category cents" lines.
create function pg_temp.month_lines(p_month date) returns text
language sql stable as $$
  select string_agg(m.type || ' ' || coalesce(c.name, 'Sin asignar') || ' ' || m.total_cents, ', '
                    order by m.type, c.name)
  from public.monthly_totals m left join public.categories c on c.id = m.category_id
  where m.month = p_month
$$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000a901","role":"authenticated"}', true);

with x as (insert into public.people (name) values ('Persona Uno') returning id)
insert into ctx select 'ana', id from x;

-- Two expenses she owes part of, and a debt without a movement.
insert into ctx select 'dinner', public.save_transaction(
  null, pg_temp.tx('expense', 90000, 'comida', '2026-10-03'),
  jsonb_build_array(jsonb_build_object('person_id', pg_temp.id('ana'), 'amount_cents', 30000)));
insert into ctx select 'house', public.save_transaction(
  null, pg_temp.tx('expense', 50000, 'casa', '2026-10-05'),
  jsonb_build_array(jsonb_build_object('person_id', pg_temp.id('ana'), 'amount_cents', 20000)));
insert into ctx select 'd_dinner', id from public.debts where transaction_id = pg_temp.id('dinner');
insert into ctx select 'd_house', id from public.debts where transaction_id = pg_temp.id('house');
with x as (
  insert into public.debts (person_id, direction, amount_cents, description, occurred_on)
  values (pg_temp.id('ana'), 'owed_to_me', 40000, 'Anotada', '2026-10-06') returning id
)
insert into ctx select 'd_noted', id from x;

-- ---------------------------------------------------------------------------
-- Two debts of expenses, with money left over
-- ---------------------------------------------------------------------------

select lives_ok(
  $$ select pg_temp.run($q$
       insert into ctx select 'both', public.save_transaction(
         null,
         pg_temp.tx('income', 60000, 'reembolso', '2026-11-10',
           jsonb_build_array(pg_temp.part('comida', 30000), pg_temp.part('casa', 20000))),
         null,
         jsonb_build_array(pg_temp.pay('d_dinner', 30000), pg_temp.pay('d_house', 20000)),
         p_income_parts => jsonb_build_array(pg_temp.part('otros', 10000)))
     $q$) $$,
  'one payment settles two debts and leaves money over'
);
select is(pg_temp.pending('d_dinner') + pg_temp.pending('d_house'), 0::bigint, 'both debts are settled');
select is(
  pg_temp.month_lines('2026-11-01'),
  'income Otros ingresos 10000, refund Casa 20000, refund Comida 30000',
  'only the expenses are refunded; the money left over is income'
);
select is(
  (select balance_cents from public.account_balances where account_id = pg_temp.id('debit')),
  (60000 - 90000 - 50000)::bigint,
  'the account gets the whole deposit once'
);

-- The same movement, edited: a partial payment by hand, the rest left over.
select lives_ok(
  $$ select pg_temp.run($q$
       select public.save_transaction(
         pg_temp.id('both'),
         pg_temp.tx('income', 60000, 'reembolso', '2026-11-10', jsonb_build_array(pg_temp.part('casa', 15000))),
         null,
         jsonb_build_array(pg_temp.pay('d_house', 15000)),
         p_income_parts => jsonb_build_array(pg_temp.part('otros', 45000)))
     $q$) $$,
  'the spread can be changed by hand'
);
select is(pg_temp.pending('d_dinner'), 30000::bigint, 'an unmarked debt opens again');
select is(pg_temp.pending('d_house'), 5000::bigint, 'a partial payment leaves the rest pending');

select throws_ok(
  $$ select pg_temp.run($q$
       update public.transactions set amount_cents = 50000 where id = pg_temp.id('both')
     $q$) $$,
  '23514', null,
  'the amount cannot go below its debts and what is left over'
);

select lives_ok(
  $$ select pg_temp.run($q$
       select public.save_transaction(
         pg_temp.id('both'), pg_temp.tx('income', 60000, 'sueldo', '2026-11-10'),
         null, '[]', p_income_parts => '[]')
     $q$) $$,
  'the payment can be unlinked'
);
select is(pg_temp.month_lines('2026-11-01'), 'income Sueldo 60000', 'and it is a regular income again');
delete from public.transactions where id = pg_temp.id('both');

-- ---------------------------------------------------------------------------
-- Mixed: an expense and a debt without a movement
-- ---------------------------------------------------------------------------

select lives_ok(
  $$ select pg_temp.run($q$
       insert into ctx select 'mixed', public.save_transaction(
         null,
         pg_temp.tx('income', 75000, 'reembolso', '2026-11-12', jsonb_build_array(pg_temp.part('comida', 30000))),
         null,
         jsonb_build_array(pg_temp.pay('d_dinner', 30000), pg_temp.pay('d_noted', 40000)),
         p_income_parts => jsonb_build_array(pg_temp.part('cobro', 40000), pg_temp.part('sueldo', 5000)))
     $q$) $$,
  'one payment settles a shared expense and a debt without a movement'
);
select is(
  pg_temp.month_lines('2026-11-01'),
  'income Sueldo 5000, refund Comida 30000',
  'the debt without a movement does not touch the budget'
);

select throws_ok(
  $$ select pg_temp.run($q$
       select public.save_transaction(
         pg_temp.id('mixed'), '{}', null, null,
         p_income_parts => jsonb_build_array(pg_temp.part('cobro', 45000)))
     $q$) $$,
  '23514', null,
  '"Cobro de deuda" cannot be more than what those debts get'
);
select throws_ok(
  $$ select public.save_transaction(
       pg_temp.id('mixed'), '{}', null, null,
       p_income_parts => jsonb_build_array(pg_temp.part('sueldo', 45000))) $$,
  '23514', null,
  'a debt without a movement needs its "Cobro de deuda" part'
);
select throws_ok(
  $$ select pg_temp.run($q$
       select public.save_transaction(
         pg_temp.id('mixed'), jsonb_build_object('refund_splits', '[]'::jsonb), null, null,
         p_income_parts => jsonb_build_array(pg_temp.part('cobro', 40000), pg_temp.part('sueldo', 10000)))
     $q$) $$,
  '23514', null,
  'payments of expenses do not fit in a smaller refund'
);
delete from public.transactions where id = pg_temp.id('mixed');
select is(pg_temp.pending('d_noted'), 40000::bigint, 'deleting the payment opens every debt again');

-- Only the debt without a movement, with money left over.
select lives_ok(
  $$ select pg_temp.run($q$
       insert into ctx select 'noted', public.save_transaction(
         null, pg_temp.tx('income', 50000, 'cobro', '2026-11-13'),
         null, jsonb_build_array(pg_temp.pay('d_noted', 40000)),
         p_income_parts => jsonb_build_array(pg_temp.part('otros', 10000)))
     $q$) $$,
  'a "Cobro de deuda" can leave money over'
);
select is(pg_temp.month_lines('2026-11-01'), 'income Otros ingresos 10000', 'only what is left over counts');
delete from public.transactions where id = pg_temp.id('noted');

-- ---------------------------------------------------------------------------
-- Budget month: each part by its own rule
-- ---------------------------------------------------------------------------

select lives_ok(
  $$ select pg_temp.run($q$
       insert into ctx select 'late', public.save_transaction(
         null,
         pg_temp.tx('income', 35000, 'reembolso', '2026-11-29', jsonb_build_array(pg_temp.part('comida', 30000))),
         null, jsonb_build_array(pg_temp.pay('d_dinner', 30000)),
         p_income_parts => jsonb_build_array(pg_temp.part('otros', 5000)))
     $q$) $$,
  'a payment at the end of the month'
);
select is(pg_temp.month_lines('2026-11-01'), 'refund Comida 30000', 'the refund counts in its month');
select is(pg_temp.month_lines('2026-12-01'), 'income Otros ingresos 5000', 'the income in the next one, as always');
select public.save_transaction(pg_temp.id('late'), '{"budget_month": "2026-10-01"}', null, null,
  p_income_parts => jsonb_build_array(pg_temp.part('otros', 5000, '2026-11-01')));
select is(
  pg_temp.month_lines('2026-10-01') || ' | ' || pg_temp.month_lines('2026-11-01'),
  'expense Casa 50000, expense Comida 90000, refund Comida 30000 | income Otros ingresos 5000',
  'and each one can be moved on its own'
);

-- ---------------------------------------------------------------------------
-- What a part can be
-- ---------------------------------------------------------------------------

create function pg_temp.with_parts(p_parts jsonb) returns uuid
language sql as $$
  select public.save_transaction(null, pg_temp.tx('income', 10000, 'sueldo', '2026-11-15'),
    p_income_parts => p_parts)
$$;
select throws_ok($$ select pg_temp.with_parts(jsonb_build_array(pg_temp.part('reembolso', 100))) $$,
  '23514', null, 'a part is not a refund');
select throws_ok($$ select pg_temp.with_parts(jsonb_build_array(pg_temp.part('comida', 100))) $$,
  '23514', null, 'nor an expense category');
select throws_ok($$ select pg_temp.with_parts(jsonb_build_array(pg_temp.part('ajena', 100))) $$,
  '23503', null, 'nor someone else''s category');
select throws_ok($$ select pg_temp.with_parts(jsonb_build_array(pg_temp.part('otros', 10000))) $$,
  '23514', null, 'the parts leave something to the movement');
select throws_ok($$ select pg_temp.with_parts(jsonb_build_array(pg_temp.part('otros', 100, '2027-03-01'))) $$,
  '23514', null, 'the month of a part is next to its date');
select throws_ok(
  $$ select pg_temp.run($q$ select pg_temp.with_parts(jsonb_build_array(pg_temp.part('cobro', 100))) $q$) $$,
  '23514', null, 'no "Cobro de deuda" without a debt');
select throws_ok(
  $$ delete from public.categories where id = pg_temp.id('otros') $$,
  '23503', null, 'a category used in a part cannot be deleted');

insert into ctx select 'plain', public.save_transaction(null, pg_temp.tx('income', 100, 'sueldo', '2026-11-16'));
select is(
  (select income_parts from public.transactions where id = pg_temp.id('plain')),
  '[]'::jsonb,
  'a call without parts works as before'
);

select * from finish();

rollback;
