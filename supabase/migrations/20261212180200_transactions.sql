-- Transactions: expenses, incomes and transfers between accounts.

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null,
  -- Always positive, in cents; the type decides the direction.
  amount_cents bigint not null,
  occurred_on date not null default current_date,
  account_id uuid not null,
  -- Transfers only: destination account.
  to_account_id uuid,
  -- Expenses and incomes only.
  category_id uuid,
  description text,
  note text,
  -- Only 'confirmed' counts towards balances, budgets and charts.
  status text not null default 'confirmed',
  source text not null default 'manual',
  -- Gmail message id, to avoid importing the same email twice (phase 3).
  email_message_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Composite FKs guarantee the referenced rows belong to the same user.
  -- NO ACTION (not RESTRICT) so deleting a user cascades cleanly, while
  -- deleting an account or category that has transactions still fails.
  constraint transactions_account_fk foreign key (account_id, user_id)
    references public.accounts (id, user_id) on delete no action,
  constraint transactions_to_account_fk foreign key (to_account_id, user_id)
    references public.accounts (id, user_id) on delete no action,
  constraint transactions_category_fk foreign key (category_id, user_id)
    references public.categories (id, user_id) on delete no action,

  constraint transactions_type_check check (type in ('expense', 'income', 'transfer')),
  constraint transactions_amount_positive check (amount_cents > 0),
  constraint transactions_status_check check (status in ('confirmed', 'pending_review', 'discarded')),
  constraint transactions_source_check check (source in ('manual', 'gmail')),
  constraint transactions_description_length check (char_length(description) <= 200),
  constraint transactions_note_length check (char_length(note) <= 1000),
  constraint transactions_transfer_shape check (
    (type = 'transfer' and to_account_id is not null and to_account_id <> account_id and category_id is null)
    or (type <> 'transfer' and to_account_id is null)
  ),
  constraint transactions_category_required check (
    type = 'transfer' or status <> 'confirmed' or category_id is not null
  ),
  constraint transactions_email_message_key unique (user_id, email_message_id)
);

create index transactions_user_occurred_idx on public.transactions (user_id, occurred_on desc, created_at desc);
create index transactions_account_idx on public.transactions (account_id);
create index transactions_to_account_idx on public.transactions (to_account_id);
create index transactions_category_idx on public.transactions (category_id);

create trigger transactions_set_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

-- The category kind must match the transaction type (expense / income).
create or replace function public.transactions_check_category_kind()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_kind text;
begin
  if new.category_id is not null then
    select c.kind into v_kind from public.categories c where c.id = new.category_id;
    if v_kind is distinct from new.type then
      raise exception 'category kind (%) does not match transaction type (%)', v_kind, new.type
        using errcode = '23514', constraint = 'transactions_category_kind';
    end if;
  end if;
  return new;
end;
$$;

create trigger transactions_check_category_kind
  before insert or update of type, category_id on public.transactions
  for each row execute function public.transactions_check_category_kind();

alter table public.transactions enable row level security;

create policy transactions_select_own on public.transactions
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy transactions_insert_own on public.transactions
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy transactions_update_own on public.transactions
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy transactions_delete_own on public.transactions
  for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.transactions from anon;
grant select, insert, update, delete on public.transactions to authenticated;
