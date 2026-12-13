-- transactions_amount_positive: when the amount may be NULL.
-- Runs inside a transaction that is rolled back: it leaves no data behind.
-- Run: npx supabase test db --remote   (or without --remote on a local database)

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(6);

-- Invented test user and accounts.
insert into auth.users (id, aud, role, email)
values ('00000000-0000-4000-8000-00000000a001', 'authenticated', 'authenticated', 'pgtap@example.invalid');

insert into public.accounts (id, user_id, name, type, statement_day) values
  ('00000000-0000-4000-8000-00000000b001', '00000000-0000-4000-8000-00000000a001', 'Débito de prueba', 'debit', null),
  ('00000000-0000-4000-8000-00000000b002', '00000000-0000-4000-8000-00000000a001', 'TDC de prueba', 'credit', 4);

select lives_ok(
  $$ insert into public.transactions
       (id, user_id, type, amount_cents, occurred_on, account_id, to_account_id, status, source)
     values
       ('00000000-0000-4000-8000-00000000c001', '00000000-0000-4000-8000-00000000a001', 'transfer', null,
        '2027-01-05', '00000000-0000-4000-8000-00000000b001', '00000000-0000-4000-8000-00000000b002',
        'pending_review', 'gmail') $$,
  'a card payment can wait for review without amount'
);

select lives_ok(
  $$ update public.transactions set status = 'discarded'
     where id = '00000000-0000-4000-8000-00000000c001' $$,
  'a card payment without amount can be discarded'
);

select throws_ok(
  $$ update public.transactions set status = 'confirmed'
     where id = '00000000-0000-4000-8000-00000000c001' $$,
  '23514',
  null,
  'a transaction without amount cannot be confirmed'
);

select throws_ok(
  $$ insert into public.transactions
       (user_id, type, amount_cents, occurred_on, account_id, to_account_id, status, source)
     values
       ('00000000-0000-4000-8000-00000000a001', 'transfer', null, '2027-01-05',
        '00000000-0000-4000-8000-00000000b001', '00000000-0000-4000-8000-00000000b002',
        'confirmed', 'manual') $$,
  '23514',
  null,
  'a confirmed transaction cannot be inserted without amount'
);

select throws_ok(
  $$ insert into public.transactions
       (user_id, type, amount_cents, occurred_on, account_id, to_account_id, status, source)
     values
       ('00000000-0000-4000-8000-00000000a001', 'transfer', 0, '2027-01-05',
        '00000000-0000-4000-8000-00000000b001', '00000000-0000-4000-8000-00000000b002',
        'discarded', 'gmail') $$,
  '23514',
  null,
  'an amount, when present, must be positive even if discarded'
);

select lives_ok(
  $$ update public.transactions set status = 'confirmed', amount_cents = 500000
     where id = '00000000-0000-4000-8000-00000000c001' $$,
  'it can be confirmed once it has an amount'
);

select * from finish();

rollback;
