-- ingest_transaction (cross-source dedupe), api_tokens and wallet_cards.
-- Runs inside a transaction that is rolled back: it leaves no data behind.
-- Run: npx supabase test db --remote   (or without --remote on a local database)

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(42);

-- Invented test users and accounts.
insert into auth.users (id, aud, role, email) values
  ('00000000-0000-4000-8000-00000000a001', 'authenticated', 'authenticated', 'pgtap-ingest@example.invalid'),
  ('00000000-0000-4000-8000-00000000a002', 'authenticated', 'authenticated', 'pgtap-ingest-2@example.invalid');

insert into public.accounts (id, user_id, name, type, statement_day) values
  ('00000000-0000-4000-8000-00000000b001', '00000000-0000-4000-8000-00000000a001', 'Débito de prueba', 'debit', null),
  ('00000000-0000-4000-8000-00000000b002', '00000000-0000-4000-8000-00000000a001', 'TDC de prueba', 'credit', 4);

-- Results of each ingest, by name.
create temp table _r (name text, outcome text, tx uuid, dup uuid);
grant all on _r to public;

create function pg_temp.ingest(
  p_name text, p_source text, p_type text, p_amount bigint, p_date date, p_account uuid,
  p_message text default null
) returns void language sql as $$
  insert into _r
  select p_name, r.outcome, r.transaction_id, r.possible_duplicate_of
  from public.ingest_transaction(
    '00000000-0000-4000-8000-00000000a001',
    p_source,
    jsonb_build_object(
      'type', p_type, 'amount_cents', p_amount, 'occurred_on', p_date,
      'account_id', p_account, 'description', 'COMERCIO DE PRUEBA',
      'merchant', 'COMERCIO DE PRUEBA', 'email_message_id', p_message
    )
  ) r
$$;

-- A confirmed manual movement, as the app would save it.
create function pg_temp.manual(
  p_id uuid, p_type text, p_amount bigint, p_date date, p_status text default 'confirmed'
) returns void language sql as $$
  insert into public.transactions
    (id, user_id, type, amount_cents, occurred_on, account_id, category_id, status, source)
  select p_id, '00000000-0000-4000-8000-00000000a001', p_type, p_amount, p_date,
    '00000000-0000-4000-8000-00000000b001', c.id, p_status, 'manual'
  from public.categories c
  where c.user_id = '00000000-0000-4000-8000-00000000a001' and c.kind = p_type and c.role is null
  order by c.name limit 1
$$;

set local role service_role;

-- 1. Wallet, then the email of the same payment.
select pg_temp.ingest('w1', 'wallet', 'expense', 15000, '2027-01-10', '00000000-0000-4000-8000-00000000b002');
select is((select outcome from _r where name = 'w1'), 'created', 'a new Wallet payment is created');
select is(
  (select sources from public.transactions where id = (select tx from _r where name = 'w1')),
  array['wallet'],
  'it is marked as arrived by Wallet'
);

select pg_temp.ingest('g1', 'gmail', 'expense', 15000, '2027-01-10', '00000000-0000-4000-8000-00000000b002', 'msg-test-1');
select is((select outcome from _r where name = 'g1'), 'duplicate', 'same amount and date: the email is a duplicate');
select is((select tx from _r where name = 'g1'), (select tx from _r where name = 'w1'), 'it points to the Wallet movement');
select is(
  (select sources from public.transactions where id = (select tx from _r where name = 'w1')),
  array['wallet', 'gmail'],
  'the movement now says it arrived by Wallet and email'
);
select is(
  (select email_message_id from public.transactions where id = (select tx from _r where name = 'w1')),
  'msg-test-1',
  'it keeps the Gmail message id, so resending the email is still a duplicate'
);

-- 2. The same source never matches itself: a second equal payment is another one.
select pg_temp.ingest('w2', 'wallet', 'expense', 15000, '2027-01-10', '00000000-0000-4000-8000-00000000b002');
select is((select outcome from _r where name = 'w2'), 'created', 'a second Wallet payment with the same amount is new');
select ok((select tx from _r where name = 'w2') <> (select tx from _r where name = 'w1'), 'it is a different movement');

-- 3. Different amount.
select pg_temp.ingest('g2', 'gmail', 'expense', 15100, '2027-01-10', '00000000-0000-4000-8000-00000000b002', 'msg-test-2');
select is((select outcome from _r where name = 'g2'), 'created', 'a different amount is a new movement');

-- 4. The ±2 day window.
select pg_temp.ingest('w3', 'wallet', 'expense', 20000, '2027-01-20', '00000000-0000-4000-8000-00000000b002');
select pg_temp.ingest('g3', 'gmail', 'expense', 20000, '2027-01-23', '00000000-0000-4000-8000-00000000b002', 'msg-test-3');
select is((select outcome from _r where name = 'g3'), 'created', 'three days apart is a new movement');
select is((select dup from _r where name = 'g3'), null, 'without a possible duplicate warning');

select pg_temp.ingest('w4', 'wallet', 'expense', 21000, '2027-01-20', '00000000-0000-4000-8000-00000000b002');
select pg_temp.ingest('g4', 'gmail', 'expense', 21000, '2027-01-22', '00000000-0000-4000-8000-00000000b002', 'msg-test-4');
select is((select outcome from _r where name = 'g4'), 'duplicate', 'two days apart is still the same payment');
select is((select tx from _r where name = 'g4'), (select tx from _r where name = 'w4'), 'it matches the Wallet one');

-- 5. Two candidates at the same distance: created with a warning.
select pg_temp.manual('00000000-0000-4000-8000-00000000c001', 'expense', 5000, '2027-02-01');
select pg_temp.manual('00000000-0000-4000-8000-00000000c002', 'expense', 5000, '2027-02-01');
select pg_temp.ingest('g5', 'gmail', 'expense', 5000, '2027-02-01', '00000000-0000-4000-8000-00000000b001', 'msg-test-5');
select is((select outcome from _r where name = 'g5'), 'created', 'a tie between two candidates creates a movement');
select ok(
  (select dup from _r where name = 'g5') in ('00000000-0000-4000-8000-00000000c001', '00000000-0000-4000-8000-00000000c002'),
  'marked as a possible duplicate of one of them'
);
select is(
  (select possible_duplicate_of from public.transactions where id = (select tx from _r where name = 'g5')),
  (select dup from _r where name = 'g5'),
  'the warning is saved on the movement'
);
select is(
  (select status from public.transactions where id = (select tx from _r where name = 'g5')),
  'pending_review',
  'and it waits in review'
);

-- 6. The nearest candidate wins.
select pg_temp.manual('00000000-0000-4000-8000-00000000c003', 'expense', 7000, '2027-02-10');
select pg_temp.manual('00000000-0000-4000-8000-00000000c004', 'expense', 7000, '2027-02-13');
select pg_temp.ingest('w6', 'wallet', 'expense', 7000, '2027-02-12', '00000000-0000-4000-8000-00000000b001');
select is((select outcome from _r where name = 'w6'), 'duplicate', 'with two candidates, the nearest one is a match');
select is((select tx from _r where name = 'w6'), '00000000-0000-4000-8000-00000000c004'::uuid, 'the one a day away, not two');
select is(
  (select sources from public.transactions where id = '00000000-0000-4000-8000-00000000c004'),
  array['wallet'],
  'a manual movement records the source it also arrived by'
);
select is(
  (select status from public.transactions where id = '00000000-0000-4000-8000-00000000c004'),
  'confirmed',
  'and stays confirmed'
);

-- 7. Discarded movements and the other direction do not count.
select pg_temp.manual('00000000-0000-4000-8000-00000000c005', 'expense', 9000, '2027-03-01', 'discarded');
select pg_temp.ingest('w7', 'wallet', 'expense', 9000, '2027-03-01', '00000000-0000-4000-8000-00000000b001');
select is((select outcome from _r where name = 'w7'), 'created', 'a discarded movement is not a candidate');

select pg_temp.manual('00000000-0000-4000-8000-00000000c006', 'income', 9500, '2027-03-01');
select pg_temp.ingest('g7', 'gmail', 'expense', 9500, '2027-03-01', '00000000-0000-4000-8000-00000000b001', 'msg-test-7');
select is((select outcome from _r where name = 'g7'), 'created', 'an income is not a candidate for an expense');

-- 8. Accounts: different ones never match; an unknown one matches any.
select pg_temp.ingest('w8', 'wallet', 'expense', 11000, '2027-03-10', '00000000-0000-4000-8000-00000000b001');
select pg_temp.ingest('g8', 'gmail', 'expense', 11000, '2027-03-10', '00000000-0000-4000-8000-00000000b002', 'msg-test-8');
select is((select outcome from _r where name = 'g8'), 'created', 'another account is a new movement');

select pg_temp.ingest('w9', 'wallet', 'expense', 12000, '2027-03-15', null);
select is(
  (select account_id from public.transactions where id = (select tx from _r where name = 'w9')),
  null,
  'a Wallet payment without mapping arrives without account'
);
select pg_temp.ingest('g9', 'gmail', 'expense', 12000, '2027-03-15', '00000000-0000-4000-8000-00000000b002', 'msg-test-9');
select is((select outcome from _r where name = 'g9'), 'duplicate', 'the email matches the Wallet payment without account');
select is(
  (select account_id from public.transactions where id = (select tx from _r where name = 'w9')),
  '00000000-0000-4000-8000-00000000b002'::uuid,
  'and fills in its account'
);

-- 9. A movement without account cannot be confirmed.
select pg_temp.ingest('w10', 'wallet', 'expense', 13000, '2027-03-20', null);
select throws_ok(
  $$ update public.transactions set status = 'confirmed',
       category_id = (select id from public.categories
                      where user_id = '00000000-0000-4000-8000-00000000a001' and kind = 'expense' and role is null
                      limit 1)
     where id = (select tx from _r where name = 'w10') $$,
  '23514',
  null,
  'confirming requires choosing the account first'
);

-- ---------------------------------------------------------------------------
-- Permissions and tokens
-- ---------------------------------------------------------------------------

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000a001","role":"authenticated"}', true);

select throws_ok(
  $$ select * from public.ingest_transaction('00000000-0000-4000-8000-00000000a001', 'wallet', '{}'::jsonb) $$,
  '42501',
  null,
  'the app cannot call ingest_transaction'
);

select throws_ok(
  $$ select * from public.use_api_token(repeat('0', 64)) $$,
  '42501',
  null,
  'the app cannot call use_api_token'
);

create temp table _token (value text);
grant all on _token to public;
insert into _token select public.create_api_token('  iPhone de prueba  ');

select ok((select value from _token) ~ '^stk_[0-9a-f]{64}$', 'create_api_token returns stk_ and 64 hex characters');

-- ingest-event looks the token up by its sha256.
reset role;
alter table _token add column hash text;
update _token set hash = encode(extensions.digest(value, 'sha256'), 'hex');
set local role service_role;
select is(
  (select user_id from public.use_api_token((select hash from _token))),
  '00000000-0000-4000-8000-00000000a001'::uuid,
  'the token authenticates its user'
);
select ok(
  (select last_used_at is not null from public.api_tokens),
  'and records when it was last used'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000a001","role":"authenticated"}', true);
select is(
  (select label from public.api_tokens),
  'iPhone de prueba',
  'the label is saved trimmed and the user sees the token row'
);

select throws_ok(
  $$ select token_hash from public.api_tokens $$,
  '42501',
  null,
  'the app cannot read the hash'
);

select throws_ok(
  $$ select public.create_api_token('   ') $$,
  '23514',
  null,
  'a token needs a label'
);

select lives_ok(
  $$ update public.api_tokens set revoked_at = now() $$,
  'the owner can revoke a token'
);

select throws_ok(
  $$ update public.api_tokens set revoked_at = null $$,
  '23514',
  null,
  'a revoked token stays revoked'
);

-- Another user sees neither the tokens nor the mappings.
reset role;
insert into public.wallet_cards (user_id, card_name, account_id)
values ('00000000-0000-4000-8000-00000000a001', 'Tarjeta  de Prueba', '00000000-0000-4000-8000-00000000b002');

select throws_ok(
  $$ insert into public.wallet_cards (user_id, card_name, account_id)
     values ('00000000-0000-4000-8000-00000000a001', ' tarjeta de prueba ', '00000000-0000-4000-8000-00000000b001') $$,
  '23505',
  null,
  'one mapping per card, ignoring case and extra spaces'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000a002","role":"authenticated"}', true);

select is((select count(*) from public.api_tokens)::int, 0, 'another user does not see the tokens');
select is((select count(*) from public.wallet_cards)::int, 0, 'another user does not see the Wallet cards');

-- service_role: the hash of a revoked token no longer authenticates.
reset role;
set local role service_role;
select is(
  (select count(*) from public.use_api_token((select hash from _token)))::int,
  0,
  'a revoked token does not authenticate'
);

select * from finish();

rollback;
