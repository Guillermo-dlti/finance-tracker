-- Second way in: iPhone Shortcuts automations send movements to the
-- ingest-event function (plan in docs/fuentes-plan.md).
--
-- api_tokens       personal tokens for ingest-event; only their hash is kept.
-- wallet_cards     "card in Wallet" → account of the app.
-- ingest_events    every authenticated request to ingest-event, with its outcome.
-- transactions     new sources (wallet, notification), `sources` (every source a
--                  movement arrived by) and no account while waiting for review.
-- ingest_transaction(user, source, tx)
--                  the cross-source dedupe rule, used by import-email and
--                  ingest-event alike.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- api_tokens
-- ---------------------------------------------------------------------------

create table public.api_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text not null,
  -- sha256 of the token, lowercase hex. The token itself is never stored.
  token_hash text not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  -- Set once; a revoked token never works again.
  revoked_at timestamptz,

  constraint api_tokens_label_length check (char_length(btrim(label)) between 1 and 60),
  constraint api_tokens_hash_format check (token_hash ~ '^[0-9a-f]{64}$'),
  constraint api_tokens_hash_key unique (token_hash),
  constraint api_tokens_id_user_id_key unique (id, user_id)
);

create index api_tokens_user_idx on public.api_tokens (user_id, created_at desc);

-- Revoking is final, and its time is the server's.
create or replace function public.api_tokens_revoke_once()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at then
    raise exception 'a revoked token stays revoked'
      using errcode = '23514', constraint = 'api_tokens_revoke_once';
  end if;
  if old.revoked_at is null and new.revoked_at is not null then
    new.revoked_at := now();
  end if;
  return new;
end;
$$;

create trigger api_tokens_revoke_once
  before update of revoked_at on public.api_tokens
  for each row execute function public.api_tokens_revoke_once();

alter table public.api_tokens enable row level security;

create policy api_tokens_select_own on public.api_tokens
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy api_tokens_update_own on public.api_tokens
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- The app sees everything but the hash, may only revoke, and creates tokens
-- through create_api_token.
revoke all on public.api_tokens from anon, authenticated;
grant select (id, user_id, label, created_at, last_used_at, revoked_at)
  on public.api_tokens to authenticated;
grant update (revoked_at) on public.api_tokens to authenticated;
grant select, insert, update, delete on public.api_tokens to service_role;

-- Creates a token for the signed-in user and returns it in clear, the only
-- time it is ever shown: "stk_" + 64 hex characters (32 random bytes).
create or replace function public.create_api_token(p_label text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_label text := btrim(coalesce(p_label, ''));
  v_token text;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if char_length(v_label) not between 1 and 60 then
    raise exception 'the label must have 1 to 60 characters'
      using errcode = '23514', constraint = 'api_tokens_label_length';
  end if;
  if (select count(*) from public.api_tokens t
      where t.user_id = v_user and t.revoked_at is null) >= 20 then
    raise exception 'too many active tokens'
      using errcode = '23514', constraint = 'api_tokens_active_limit';
  end if;

  v_token := 'stk_' || encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.api_tokens (user_id, label, token_hash)
  values (v_user, v_label, encode(extensions.digest(v_token, 'sha256'), 'hex'));
  return v_token;
end;
$$;

revoke all on function public.create_api_token(text) from public, anon;
grant execute on function public.create_api_token(text) to authenticated;

-- For ingest-event (service_role): the active token with that hash, marking
-- it as used. No row means invalid or revoked.
create or replace function public.use_api_token(p_hash text)
returns table (token_id uuid, user_id uuid)
language sql
set search_path = ''
as $$
  update public.api_tokens t
  set last_used_at = now()
  where t.token_hash = p_hash and t.revoked_at is null
  returning t.id, t.user_id;
$$;

revoke all on function public.use_api_token(text) from public, anon, authenticated;
grant execute on function public.use_api_token(text) to service_role;

-- ---------------------------------------------------------------------------
-- wallet_cards
-- ---------------------------------------------------------------------------

create table public.wallet_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The card's name as the Shortcuts "Transacción" automation reports it.
  card_name text not null,
  -- Lowercase, trimmed, single spaces: one mapping per card.
  card_key text generated always as (lower(regexp_replace(btrim(card_name), '\s+', ' ', 'g'))) stored,
  account_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint wallet_cards_name_length check (char_length(btrim(card_name)) between 1 and 100),
  constraint wallet_cards_user_card_key unique (user_id, card_key),
  constraint wallet_cards_account_fk foreign key (account_id, user_id)
    references public.accounts (id, user_id) on delete cascade
);

create index wallet_cards_account_idx on public.wallet_cards (account_id);

create trigger wallet_cards_set_updated_at
  before update on public.wallet_cards
  for each row execute function public.set_updated_at();

alter table public.wallet_cards enable row level security;

create policy wallet_cards_select_own on public.wallet_cards
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy wallet_cards_insert_own on public.wallet_cards
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy wallet_cards_update_own on public.wallet_cards
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy wallet_cards_delete_own on public.wallet_cards
  for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.wallet_cards from anon;
grant select, insert, update, delete on public.wallet_cards to authenticated;

-- ---------------------------------------------------------------------------
-- transactions
-- ---------------------------------------------------------------------------

alter table public.transactions
  drop constraint transactions_source_check,
  add constraint transactions_source_check
    check (source in ('manual', 'gmail', 'wallet', 'notification')),
  -- Every automatic source the movement arrived by (the dedupe adds to it).
  add column sources text[] not null default '{}',
  add constraint transactions_sources_check
    check (sources <@ array['gmail', 'wallet', 'notification']::text[]),
  -- A Wallet payment whose card has no mapping arrives without account; it is
  -- chosen on review. Confirmed movements and transfers always have one.
  alter column account_id drop not null,
  add constraint transactions_account_required check (
    account_id is not null
    or (type <> 'transfer' and status in ('pending_review', 'discarded'))
  );

-- Imported emails arrived by Gmail. updated_at stays as it was.
alter table public.transactions disable trigger transactions_set_updated_at;
update public.transactions set sources = '{gmail}' where source = 'gmail';
alter table public.transactions enable trigger transactions_set_updated_at;

-- Dedupe candidates: same user, type and amount, near the date.
create index transactions_dedupe_idx on public.transactions (user_id, type, amount_cents, occurred_on)
  where status <> 'discarded';

-- ---------------------------------------------------------------------------
-- ingest_events: one row per authenticated request to ingest-event.
-- ---------------------------------------------------------------------------

create table public.ingest_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  token_id uuid,
  -- NULL when the request did not say a valid source.
  source text,
  received_at timestamptz not null default now(),
  occurred_at timestamptz,
  amount_cents bigint,
  merchant text,
  card text,
  text text,
  -- created: a new movement in "Por revisar". duplicate: it matched one that
  -- already existed. error: nothing was created (see error).
  status text not null,
  error text,
  transaction_id uuid,
  -- The JSON received (cut), kept only on error to fix the shortcut or parser.
  raw jsonb,

  constraint ingest_events_source_check check (source in ('wallet', 'notification')),
  constraint ingest_events_status_check check (status in ('created', 'duplicate', 'error')),
  constraint ingest_events_merchant_length check (char_length(merchant) <= 200),
  constraint ingest_events_card_length check (char_length(card) <= 100),
  constraint ingest_events_text_length check (char_length(text) <= 2000),
  constraint ingest_events_error_length check (char_length(error) <= 1000),
  constraint ingest_events_raw_size check (octet_length(raw::text) <= 20000),
  constraint ingest_events_raw_only_on_error check (status = 'error' or raw is null),
  constraint ingest_events_token_fk foreign key (token_id, user_id)
    references public.api_tokens (id, user_id) on delete set null (token_id),
  constraint ingest_events_transaction_fk foreign key (transaction_id, user_id)
    references public.transactions (id, user_id) on delete set null (transaction_id)
);

create index ingest_events_user_idx on public.ingest_events (user_id, received_at desc);
create index ingest_events_token_idx on public.ingest_events (token_id) where token_id is not null;
create index ingest_events_transaction_idx on public.ingest_events (transaction_id)
  where transaction_id is not null;

alter table public.ingest_events enable row level security;

-- Users read and delete their own log; only ingest-event (service_role) writes.
create policy ingest_events_select_own on public.ingest_events
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy ingest_events_delete_own on public.ingest_events
  for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.ingest_events from anon, authenticated;
grant select, delete on public.ingest_events to authenticated;
grant select, insert, update, delete on public.ingest_events to service_role;

-- ---------------------------------------------------------------------------
-- ingest_transaction: the cross-source dedupe rule.
-- ---------------------------------------------------------------------------
--
-- p_tx: {type, amount_cents, occurred_on, account_id, to_account_id,
--        category_id, description, merchant, concept, refund_splits,
--        possible_duplicate_of, email_message_id}
--
-- For an expense or income with amount, the candidates are the user's
-- movements that are not discarded, of the same type and amount, dated within
-- ±2 days, on the same account (not compared when either has none), and that
-- did not already arrive by this same source: a source never reports the same
-- payment twice, so two equal coffees on consecutive days stay two.
--
--   one nearest candidate   → nothing is created; the source is added to it
--                             (and its account, merchant and Gmail id filled
--                             in when missing). outcome 'duplicate'.
--   a tie at the nearest    → created in review with possible_duplicate_of set
--                             to the newest of the tie. outcome 'created'.
--   none                    → created in review. outcome 'created'.
--
-- Transfers and movements without amount are always created (as before).
-- A per-user lock keeps two simultaneous requests from creating two.

create or replace function public.ingest_transaction(p_user_id uuid, p_source text, p_tx jsonb)
returns table (outcome text, transaction_id uuid, possible_duplicate_of uuid)
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_type text := p_tx ->> 'type';
  v_amount bigint := (p_tx ->> 'amount_cents')::bigint;
  v_date date := (p_tx ->> 'occurred_on')::date;
  v_account uuid := (p_tx ->> 'account_id')::uuid;
  v_message text := nullif(p_tx ->> 'email_message_id', '');
  v_duplicate uuid := (p_tx ->> 'possible_duplicate_of')::uuid;
  v_count int;
  v_match uuid;
  v_id uuid;
begin
  if p_user_id is null then
    raise exception 'user required' using errcode = '22023';
  end if;
  if p_source is null or p_source not in ('gmail', 'wallet', 'notification') then
    raise exception 'unknown source %', p_source using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('ingest:' || p_user_id::text, 0));

  if v_type in ('expense', 'income') and v_amount is not null and v_date is not null then
    with candidates as (
      select t.id, t.created_at, abs(t.occurred_on - v_date) as distance
      from public.transactions t
      where t.user_id = p_user_id
        and t.status <> 'discarded'
        and t.type = v_type
        and t.amount_cents = v_amount
        and t.occurred_on between v_date - 2 and v_date + 2
        and (v_account is null or t.account_id is null or t.account_id = v_account)
        and not (p_source = any (t.sources))
    ),
    nearest as (
      select c.id, c.created_at from candidates c
      where c.distance = (select min(distance) from candidates)
    )
    select count(*), (array_agg(n.id order by n.created_at desc, n.id))[1]
    into v_count, v_match
    from nearest n;

    if v_count = 1 then
      update public.transactions t
      set sources = t.sources || p_source,
          account_id = coalesce(t.account_id, v_account),
          merchant = coalesce(t.merchant, nullif(p_tx ->> 'merchant', '')),
          email_message_id = coalesce(t.email_message_id, v_message)
      where t.id = v_match;
      return query select 'duplicate'::text, v_match, null::uuid;
      return;
    elsif v_count > 1 then
      v_duplicate := v_match;
    end if;
  end if;

  insert into public.transactions (
    user_id, type, amount_cents, occurred_on, account_id, to_account_id,
    category_id, description, merchant, concept, refund_splits,
    possible_duplicate_of, status, source, sources, email_message_id
  ) values (
    p_user_id,
    v_type,
    v_amount,
    v_date,
    v_account,
    (p_tx ->> 'to_account_id')::uuid,
    (p_tx ->> 'category_id')::uuid,
    nullif(p_tx ->> 'description', ''),
    nullif(p_tx ->> 'merchant', ''),
    nullif(p_tx ->> 'concept', ''),
    coalesce(p_tx -> 'refund_splits', '[]'::jsonb),
    v_duplicate,
    'pending_review',
    p_source,
    array[p_source],
    v_message
  )
  returning id into v_id;

  return query select 'created'::text, v_id, v_duplicate;
end;
$$;

revoke all on function public.ingest_transaction(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.ingest_transaction(uuid, text, jsonb) to service_role;
