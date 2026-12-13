-- Accounts: cash, debit and credit accounts owned by a user.

-- Shared trigger function to keep updated_at current.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  type text not null,
  -- For credit accounts this is the amount owed (positive = debt).
  initial_balance_cents bigint not null default 0,
  -- Last 4 digits of cards / account numbers, used to match bank emails.
  last_four text[] not null default '{}',
  -- Credit only: day of the month the statement closes.
  statement_day smallint,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint accounts_id_user_id_key unique (id, user_id),
  constraint accounts_name_length check (char_length(btrim(name)) between 1 and 60),
  constraint accounts_type_check check (type in ('cash', 'debit', 'credit')),
  constraint accounts_last_four_format check (
    array_position(last_four, null) is null
    and array_to_string(last_four, ',') ~ '^([0-9]{4}(,[0-9]{4})*)?$'
  ),
  constraint accounts_statement_day_range check (statement_day between 1 and 31),
  constraint accounts_statement_day_credit_only check (type = 'credit' or statement_day is null)
);

create index accounts_user_id_idx on public.accounts (user_id);

create trigger accounts_set_updated_at
  before update on public.accounts
  for each row execute function public.set_updated_at();

-- A last-four value must identify a single account of the user, so the
-- email importer can tell which account a bank notification belongs to.
create or replace function public.accounts_check_last_four()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(distinct x) from unnest(new.last_four) as x) <> cardinality(new.last_four) then
    raise exception 'last_four values must be unique within the account'
      using errcode = '23505', constraint = 'accounts_last_four_unique';
  end if;

  if exists (
    select 1
    from public.accounts a
    where a.user_id = new.user_id
      and a.id <> new.id
      and a.last_four && new.last_four
  ) then
    raise exception 'last_four already used by another account'
      using errcode = '23505', constraint = 'accounts_last_four_unique';
  end if;

  return new;
end;
$$;

create trigger accounts_check_last_four
  before insert or update of last_four, user_id on public.accounts
  for each row execute function public.accounts_check_last_four();

-- Row level security: each user only sees and changes their own rows.
alter table public.accounts enable row level security;

create policy accounts_select_own on public.accounts
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy accounts_insert_own on public.accounts
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy accounts_update_own on public.accounts
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy accounts_delete_own on public.accounts
  for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.accounts from anon;
grant select, insert, update, delete on public.accounts to authenticated;
