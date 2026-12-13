-- Gmail import (phase 3): imported transactions wait in "Por revisar", and
-- every email the import-email function receives is logged in email_imports.

-- ---------------------------------------------------------------------------
-- transactions
-- ---------------------------------------------------------------------------

alter table public.transactions
  -- Merchant or counterparty as the bank wrote it. Key for suggesting the
  -- category of the next import from the same merchant.
  add column merchant text,
  -- Manual transaction that looks like the same movement (same account,
  -- amount and date). Only informative, for the review screen.
  add column possible_duplicate_of uuid,
  add constraint transactions_merchant_length check (char_length(merchant) <= 200),
  add constraint transactions_id_user_id_key unique (id, user_id);

alter table public.transactions
  add constraint transactions_possible_duplicate_fk foreign key (possible_duplicate_of, user_id)
    references public.transactions (id, user_id) on delete set null (possible_duplicate_of),
  add constraint transactions_not_own_duplicate check (possible_duplicate_of <> id);

-- Card payment emails carry no amount: the amount is filled in on review.
-- A NULL amount is allowed only while the transaction is pending review.
-- (A CHECK passes on NULL, hence the explicit IS NOT NULL.)
alter table public.transactions
  alter column amount_cents drop not null,
  drop constraint transactions_amount_positive,
  add constraint transactions_amount_positive check (
    (amount_cents is not null and amount_cents > 0)
    or (amount_cents is null and status = 'pending_review')
  );

create index transactions_possible_duplicate_idx on public.transactions (possible_duplicate_of)
  where possible_duplicate_of is not null;

-- Review inbox and its counter.
create index transactions_pending_review_idx on public.transactions (user_id, occurred_on desc)
  where status = 'pending_review';

-- Category suggestion: last confirmed transaction of the same merchant.
create index transactions_user_merchant_idx on public.transactions (user_id, lower(merchant))
  where merchant is not null;

-- ---------------------------------------------------------------------------
-- email_imports: one row per Gmail message received by import-email.
-- ---------------------------------------------------------------------------

create table public.email_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  message_id text not null,
  received_at timestamptz,
  subject text,
  -- imported: a transaction was created (or already existed).
  -- unrecognized: the parser did not understand the email.
  -- no_account: understood, but no account matches its last four digits.
  status text not null,
  error text,
  -- Plain-text body, kept only when the import failed, to fix the parser.
  body text,
  transaction_id uuid,
  -- The user has seen a failed import and dismissed it.
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint email_imports_user_message_key unique (user_id, message_id),
  constraint email_imports_status_check check (status in ('imported', 'unrecognized', 'no_account')),
  constraint email_imports_message_id_length check (char_length(message_id) between 1 and 200),
  constraint email_imports_subject_length check (char_length(subject) <= 500),
  constraint email_imports_error_length check (char_length(error) <= 1000),
  constraint email_imports_body_length check (char_length(body) <= 100000),
  constraint email_imports_body_only_on_failure check (status <> 'imported' or body is null),
  constraint email_imports_transaction_fk foreign key (transaction_id, user_id)
    references public.transactions (id, user_id) on delete set null (transaction_id)
);

create index email_imports_unresolved_idx on public.email_imports (user_id, created_at desc)
  where status <> 'imported' and not resolved;
create index email_imports_transaction_idx on public.email_imports (transaction_id)
  where transaction_id is not null;

create trigger email_imports_set_updated_at
  before update on public.email_imports
  for each row execute function public.set_updated_at();

alter table public.email_imports enable row level security;

-- Users read their own log, mark failures as resolved and delete rows.
-- Inserts come only from the import-email function (service_role).
create policy email_imports_select_own on public.email_imports
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy email_imports_update_own on public.email_imports
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy email_imports_delete_own on public.email_imports
  for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.email_imports from anon, authenticated;
grant select, delete on public.email_imports to authenticated;
grant update (resolved) on public.email_imports to authenticated;
grant select, insert, update, delete on public.email_imports to service_role;
