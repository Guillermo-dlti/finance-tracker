-- Phase 7: accounts with people. People who owe you or whom you owe, debts in
-- both directions, partial payments, and system categories so that paying or
-- collecting a debt never inflates or shrinks the budget without a reason.
--
-- Budget rules (see docs/fase7-plan.md):
--   Shared expense: the expense counts in full. Its payment is a refund whose
--     refund_splits cover the expense category, in the month of the payment.
--   Loan you make: an expense in the system category "Préstamos" (role loans);
--     its payment is a refund split to it.
--   You owe, "un gasto mío" (i_owe_kind expense): nothing counts until you pay;
--     the payment is an expense in a regular category.
--   You owe, "me prestaron dinero" (i_owe_kind borrowed), and debts owed to you
--     with no expense behind them: their payment goes to a debt_settlement
--     category ("Pago de deuda" / "Cobro de deuda"), which monthly_totals
--     leaves out. Balances still move.

-- ---------------------------------------------------------------------------
-- categories.role: system categories found by role, not by name
-- ---------------------------------------------------------------------------

alter table public.categories
  add column role text,
  add constraint categories_role_check check (role in ('loans', 'debt_settlement')),
  add constraint categories_role_loans_expense check (role is distinct from 'loans' or kind = 'expense'),
  add constraint categories_role_plain check (role is null or (not is_refund and not is_fixed));

create unique index categories_user_kind_role_key on public.categories (user_id, kind, role)
  where role is not null;

-- Users cannot give, change or remove a role, nor delete a system category.
-- Migrations and security definer functions run as another role, and deleting
-- the whole user cascades as the auth admin, so both still work.
create or replace function public.categories_protect_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' then
    if tg_op = 'INSERT' then
      if new.role is not null then
        raise exception 'the role of a category is set by the system'
          using errcode = '23514', constraint = 'categories_role_system';
      end if;
    elsif tg_op = 'UPDATE' then
      if new.role is distinct from old.role then
        raise exception 'the role of a category is set by the system'
          using errcode = '23514', constraint = 'categories_role_system';
      end if;
    elsif old.role is not null then
      raise exception 'a system category cannot be deleted'
        using errcode = '23503', constraint = 'categories_role_system';
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger categories_protect_role
  before insert or update or delete on public.categories
  for each row execute function public.categories_protect_role();

-- Gives a user the system categories. An existing category with the same name
-- and kind takes the role (and stops being fixed / refund / archived) instead
-- of getting a duplicate.
create or replace function public.ensure_system_categories(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
begin
  for v in
    select * from (values
      ('expense', 'Préstamos',      'loans',           125),
      ('expense', 'Pago de deuda',  'debt_settlement', 135),
      ('income',  'Cobro de deuda', 'debt_settlement', 45)
    ) as s(kind, name, role, sort_order)
  loop
    if exists (
      select 1 from public.categories c
      where c.user_id = p_user_id and c.kind = v.kind and c.role = v.role
    ) then
      continue;
    end if;

    update public.categories c
    set role = v.role, is_fixed = false, is_refund = false, archived = false
    where c.user_id = p_user_id and c.kind = v.kind and c.name = v.name and c.role is null;

    if not found then
      insert into public.categories (user_id, kind, name, sort_order, role)
      values (p_user_id, v.kind, v.name, v.sort_order, v.role);
    end if;
  end loop;
end;
$$;

revoke execute on function public.ensure_system_categories(uuid) from public, anon, authenticated;

-- Default categories, now with the system ones.
create or replace function public.create_default_categories(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.categories (user_id, kind, name, icon, color, sort_order, is_refund)
  values
    (p_user_id, 'expense', 'Comida',          '🍽️', '#ed990e', 10, false),
    (p_user_id, 'expense', 'Súper',           '🛒', '#139948', 20, false),
    (p_user_id, 'expense', 'Transporte',      '🚌', '#257de0', 30, false),
    (p_user_id, 'expense', 'Gasolina',        '⛽', '#45c1d4', 40, false),
    (p_user_id, 'expense', 'Casa',            '🏠', '#74289f', 50, false),
    (p_user_id, 'expense', 'Servicios',       '💡', '#a27825', 60, false),
    (p_user_id, 'expense', 'Salud',           '🩺', '#ed7de5', 70, false),
    (p_user_id, 'expense', 'Ropa',            '👕', '#a22783', 80, false),
    (p_user_id, 'expense', 'Entretenimiento', '🎬', '#935fdc', 90, false),
    (p_user_id, 'expense', 'Suscripciones',   '📺', '#544dc8', 100, false),
    (p_user_id, 'expense', 'Educación',       '📚', '#306324', 110, false),
    (p_user_id, 'expense', 'Regalos',         '🎁', '#ab6595', 120, false),
    (p_user_id, 'expense', 'Otros',           '📦', '#843f0f', 130, false),
    (p_user_id, 'income',  'Sueldo',          '💼', '#15803d', 10, false),
    (p_user_id, 'income',  'Reembolso',       '↩️', '#0284c7', 20, true),
    (p_user_id, 'income',  'Intereses',       '📈', '#0f766e', 30, false),
    (p_user_id, 'income',  'Otros ingresos',  '💰', '#65a30d', 40, false)
  on conflict (user_id, kind, name) do nothing;
  perform public.ensure_system_categories(p_user_id);
end;
$$;

revoke execute on function public.create_default_categories(uuid) from public, anon, authenticated;

-- Backfill users that already exist.
select public.ensure_system_categories(u.id) from auth.users u;

-- ---------------------------------------------------------------------------
-- people
-- ---------------------------------------------------------------------------

create table public.people (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint people_id_user_id_key unique (id, user_id),
  constraint people_name_length check (char_length(btrim(name)) between 1 and 80)
);

create unique index people_user_name_key on public.people (user_id, lower(btrim(name)));

create trigger people_set_updated_at
  before update on public.people
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- person_senders: a remembered bank sender (SPEI merchant) → person
-- ---------------------------------------------------------------------------

create table public.person_senders (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- lower(btrim(transactions.merchant))
  sender_key text not null,
  person_id uuid not null,
  created_at timestamptz not null default now(),

  primary key (user_id, sender_key),
  constraint person_senders_person_fk foreign key (person_id, user_id)
    references public.people (id, user_id) on delete cascade,
  constraint person_senders_key_format check (
    sender_key = lower(btrim(sender_key)) and char_length(sender_key) between 1 and 200
  )
);

create index person_senders_person_idx on public.person_senders (person_id);

-- ---------------------------------------------------------------------------
-- debts
-- ---------------------------------------------------------------------------

create table public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  person_id uuid not null,
  -- owed_to_me: the person owes you. i_owe: you owe the person.
  direction text not null,
  -- i_owe only: "un gasto mío" (expense, with category_id) or
  -- "me prestaron dinero" (borrowed, without category).
  i_owe_kind text,
  amount_cents bigint not null,
  description text,
  occurred_on date not null default current_date,
  -- owed_to_me only: the expense the person owes part of (a share). NULL means
  -- a debt noted without a movement.
  transaction_id uuid,
  -- i_owe expense only: the category the payment counts in.
  category_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint debts_id_user_id_key unique (id, user_id),
  -- One share per person and expense.
  constraint debts_transaction_person_key unique (transaction_id, person_id),
  constraint debts_person_fk foreign key (person_id, user_id)
    references public.people (id, user_id) on delete no action,
  -- Shares go with their expense, unless they have payments (see the
  -- transactions_prevent_delete_paid_debts trigger and debt_payments_debt_fk).
  constraint debts_transaction_fk foreign key (transaction_id, user_id)
    references public.transactions (id, user_id) on delete cascade,
  constraint debts_category_fk foreign key (category_id, user_id)
    references public.categories (id, user_id) on delete no action,
  constraint debts_direction_check check (direction in ('owed_to_me', 'i_owe')),
  constraint debts_amount_positive check (amount_cents > 0),
  constraint debts_description_length check (char_length(description) <= 200),
  -- Never NULL (a CHECK lets NULL pass): a debt you owe must say what it was.
  constraint debts_shape check (
    case direction
      when 'owed_to_me' then i_owe_kind is null and category_id is null
      when 'i_owe' then transaction_id is null and coalesce(
        (i_owe_kind = 'expense' and category_id is not null)
        or (i_owe_kind = 'borrowed' and category_id is null),
        false
      )
      else false
    end
  )
);

create index debts_user_person_idx on public.debts (user_id, person_id, occurred_on);
create index debts_person_idx on public.debts (person_id);
create index debts_category_idx on public.debts (category_id) where category_id is not null;

create trigger debts_set_updated_at
  before update on public.debts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- debt_payments: part of a movement that pays a debt
-- ---------------------------------------------------------------------------

create table public.debt_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  debt_id uuid not null,
  transaction_id uuid not null,
  amount_cents bigint not null,
  created_at timestamptz not null default now(),

  constraint debt_payments_debt_transaction_key unique (debt_id, transaction_id),
  -- A debt with payments cannot be deleted; deleting the movement removes the
  -- payment and the debt opens again.
  constraint debt_payments_debt_fk foreign key (debt_id, user_id)
    references public.debts (id, user_id) on delete no action,
  constraint debt_payments_transaction_fk foreign key (transaction_id, user_id)
    references public.transactions (id, user_id) on delete cascade,
  constraint debt_payments_amount_positive check (amount_cents > 0)
);

create index debt_payments_transaction_idx on public.debt_payments (transaction_id);

-- ---------------------------------------------------------------------------
-- Validation
-- ---------------------------------------------------------------------------

-- A share points to a confirmed expense; an i_owe expense debt to a regular
-- expense category. Who and what a debt is cannot change once it has payments.
create or replace function public.debts_check()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_type text;
  v_status text;
  v_kind text;
  v_role text;
begin
  if new.transaction_id is not null then
    select t.type, t.status into v_type, v_status
    from public.transactions t where t.id = new.transaction_id;
    if v_type is distinct from 'expense' or v_status is distinct from 'confirmed' then
      raise exception 'a share must belong to a confirmed expense'
        using errcode = '23514', constraint = 'debts_transaction_expense';
    end if;
  end if;

  if new.category_id is not null then
    select c.kind, c.role into v_kind, v_role from public.categories c where c.id = new.category_id;
    if v_kind is distinct from 'expense' or v_role is not null then
      raise exception 'a debt counts in a regular expense category'
        using errcode = '23514', constraint = 'debts_category_expense';
    end if;
  end if;

  if tg_op = 'UPDATE'
    and (new.person_id, new.direction, new.transaction_id, new.i_owe_kind)
      is distinct from (old.person_id, old.direction, old.transaction_id, old.i_owe_kind)
    and exists (select 1 from public.debt_payments p where p.debt_id = old.id) then
    raise exception 'a debt with payments keeps its person and kind'
      using errcode = '23514', constraint = 'debts_locked_by_payments';
  end if;

  return new;
end;
$$;

create trigger debts_check
  before insert or update on public.debts
  for each row execute function public.debts_check();

-- The class of a payment matches its debt:
--   owed_to_me with an expense → an income in a refund category
--   owed_to_me without one     → an income in "Cobro de deuda"
--   i_owe expense              → an expense in a regular category
--   i_owe borrowed             → an expense in "Pago de deuda"
-- and the movement is confirmed.
create or replace function public.check_debt_payment(p_debt_id uuid, p_transaction_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  d public.debts;
  t public.transactions;
  v_is_refund boolean;
  v_role text;
  v_ok boolean;
begin
  select * into d from public.debts where id = p_debt_id;
  select * into t from public.transactions where id = p_transaction_id;
  if d.id is null or t.id is null then
    return;
  end if;

  if t.status <> 'confirmed' or t.amount_cents is null then
    raise exception 'only confirmed movements pay debts'
      using errcode = '23514', constraint = 'debt_payments_confirmed';
  end if;

  select c.is_refund, c.role into v_is_refund, v_role from public.categories c where c.id = t.category_id;

  v_ok := case
    when d.direction = 'owed_to_me' and d.transaction_id is not null then
      t.type = 'income' and coalesce(v_is_refund, false)
    when d.direction = 'owed_to_me' then
      t.type = 'income' and v_role is not distinct from 'debt_settlement'
    when d.i_owe_kind = 'expense' then
      t.type = 'expense' and t.category_id is not null and v_role is null
    else
      t.type = 'expense' and v_role is not distinct from 'debt_settlement'
  end;

  if not v_ok then
    raise exception 'the movement does not match the kind of debt it pays'
      using errcode = '23514', constraint = 'debt_payments_class';
  end if;
end;
$$;

create or replace function public.debt_payments_check()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.check_debt_payment(new.debt_id, new.transaction_id);
  return new;
end;
$$;

create trigger debt_payments_check
  before insert or update on public.debt_payments
  for each row execute function public.debt_payments_check();

-- Totals, checked at commit so a single save can lower an amount and its
-- shares or payments together:
--   the shares of an expense add up to at most the expense
--   the payments of a debt add up to at most the debt
--   the payments a movement makes add up to at most the movement
create or replace function public.check_transaction_debt_totals(p_transaction_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_amount bigint;
  v_shares bigint;
  v_paid bigint;
begin
  select t.amount_cents into v_amount from public.transactions t where t.id = p_transaction_id;
  if not found then
    return;
  end if;

  select coalesce(sum(d.amount_cents), 0) into v_shares
  from public.debts d where d.transaction_id = p_transaction_id;
  if v_shares > 0 and v_shares > coalesce(v_amount, 0) then
    raise exception 'people owe more (%) than the expense (%)', v_shares, v_amount
      using errcode = '23514', constraint = 'debts_shares_total';
  end if;

  select coalesce(sum(p.amount_cents), 0) into v_paid
  from public.debt_payments p where p.transaction_id = p_transaction_id;
  if v_paid > 0 and v_paid > coalesce(v_amount, 0) then
    raise exception 'the movement pays more (%) than its amount (%)', v_paid, v_amount
      using errcode = '23514', constraint = 'debt_payments_transaction_total';
  end if;
end;
$$;

create or replace function public.check_debt_paid_total(p_debt_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_amount bigint;
  v_paid bigint;
begin
  select d.amount_cents into v_amount from public.debts d where d.id = p_debt_id;
  if not found then
    return;
  end if;
  select coalesce(sum(p.amount_cents), 0) into v_paid
  from public.debt_payments p where p.debt_id = p_debt_id;
  if v_paid > v_amount then
    raise exception 'the debt is paid more (%) than its amount (%)', v_paid, v_amount
      using errcode = '23514', constraint = 'debt_payments_debt_total';
  end if;
end;
$$;

create or replace function public.debts_check_totals()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.transaction_id is not null then
    perform public.check_transaction_debt_totals(new.transaction_id);
  end if;
  perform public.check_debt_paid_total(new.id);
  return null;
end;
$$;

create constraint trigger debts_check_totals
  after insert or update on public.debts
  deferrable initially deferred
  for each row execute function public.debts_check_totals();

create or replace function public.debt_payments_check_totals()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.check_debt_paid_total(new.debt_id);
  perform public.check_transaction_debt_totals(new.transaction_id);
  return null;
end;
$$;

create constraint trigger debt_payments_check_totals
  after insert or update on public.debt_payments
  deferrable initially deferred
  for each row execute function public.debt_payments_check_totals();

-- Changing a movement keeps its debts valid: an expense with shares stays a
-- confirmed expense, a movement that pays debts keeps its type and status and
-- a category of the right class. Amounts are checked at commit.
create or replace function public.transactions_check_debts()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_payment record;
begin
  if exists (select 1 from public.debts d where d.transaction_id = new.id)
    and (new.type <> 'expense' or new.status <> 'confirmed') then
    raise exception 'people owe part of this expense: it stays a confirmed expense'
      using errcode = '23514', constraint = 'debts_transaction_expense';
  end if;

  for v_payment in select p.debt_id from public.debt_payments p where p.transaction_id = new.id
  loop
    if new.type <> old.type or new.status <> old.status then
      raise exception 'a movement that pays a debt keeps its type and status'
        using errcode = '23514', constraint = 'debt_payments_class';
    end if;
    perform public.check_debt_payment(v_payment.debt_id, new.id);
  end loop;

  return null;
end;
$$;

create trigger transactions_check_debts
  after update of type, status, category_id, amount_cents on public.transactions
  for each row execute function public.transactions_check_debts();

create or replace function public.transactions_check_debt_totals()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.check_transaction_debt_totals(new.id);
  return null;
end;
$$;

create constraint trigger transactions_check_debt_totals
  after update of amount_cents on public.transactions
  deferrable initially deferred
  for each row execute function public.transactions_check_debt_totals();

-- An expense whose shares already have payments cannot be deleted: remove the
-- payments first. Unpaid shares go with it (cascade). Deleting the whole user
-- is allowed. security definer: it reads auth.users.
create or replace function public.transactions_prevent_delete_paid_debts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from auth.users u where u.id = old.user_id) then
    return old;
  end if;
  if exists (
    select 1 from public.debts d
    join public.debt_payments p on p.debt_id = d.id
    where d.transaction_id = old.id
  ) then
    raise exception 'this expense has payments from people linked to it'
      using errcode = '23503', constraint = 'debts_paid_transaction';
  end if;
  return old;
end;
$$;

revoke execute on function public.transactions_prevent_delete_paid_debts() from public, anon, authenticated;

create trigger transactions_prevent_delete_paid_debts
  before delete on public.transactions
  for each row execute function public.transactions_prevent_delete_paid_debts();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.people enable row level security;
alter table public.person_senders enable row level security;
alter table public.debts enable row level security;
alter table public.debt_payments enable row level security;

create policy people_select_own on public.people
  for select to authenticated using ((select auth.uid()) = user_id);
create policy people_insert_own on public.people
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy people_update_own on public.people
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy people_delete_own on public.people
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy person_senders_select_own on public.person_senders
  for select to authenticated using ((select auth.uid()) = user_id);
create policy person_senders_insert_own on public.person_senders
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy person_senders_delete_own on public.person_senders
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy debts_select_own on public.debts
  for select to authenticated using ((select auth.uid()) = user_id);
create policy debts_insert_own on public.debts
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy debts_update_own on public.debts
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy debts_delete_own on public.debts
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy debt_payments_select_own on public.debt_payments
  for select to authenticated using ((select auth.uid()) = user_id);
create policy debt_payments_insert_own on public.debt_payments
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy debt_payments_update_own on public.debt_payments
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy debt_payments_delete_own on public.debt_payments
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.people, public.person_senders, public.debts, public.debt_payments from anon;
grant select, insert, update, delete on public.people to authenticated;
grant select, insert, delete on public.person_senders to authenticated;
grant select, insert, update, delete on public.debts to authenticated;
grant select, insert, update, delete on public.debt_payments to authenticated;
grant select on public.people, public.person_senders, public.debts, public.debt_payments to service_role;

-- ---------------------------------------------------------------------------
-- Views
-- ---------------------------------------------------------------------------

-- Each debt with what has been paid and what is pending, plus its expense.
create view public.debt_balances
with (security_invoker = true)
as
select
  d.id,
  d.user_id,
  d.person_id,
  d.direction,
  d.i_owe_kind,
  d.amount_cents,
  d.description,
  d.occurred_on,
  d.transaction_id,
  d.category_id,
  d.created_at,
  coalesce(p.paid, 0)::bigint as paid_cents,
  (d.amount_cents - coalesce(p.paid, 0))::bigint as pending_cents,
  t.description as transaction_description,
  t.merchant as transaction_merchant,
  t.category_id as transaction_category_id,
  t.amount_cents as transaction_amount_cents
from public.debts d
left join lateral (
  select sum(dp.amount_cents) as paid from public.debt_payments dp where dp.debt_id = d.id
) p on true
left join public.transactions t on t.id = d.transaction_id;

-- What each person owes you and what you owe them, still pending.
create view public.person_balances
with (security_invoker = true)
as
select
  p.id as person_id,
  p.user_id,
  p.name,
  p.archived,
  coalesce(sum(b.pending_cents) filter (where b.direction = 'owed_to_me'), 0)::bigint
    as owed_to_me_cents,
  coalesce(sum(b.pending_cents) filter (where b.direction = 'i_owe'), 0)::bigint
    as i_owe_cents,
  count(b.id) filter (where b.pending_cents > 0)::int as open_debts
from public.people p
left join public.debt_balances b on b.person_id = p.id
group by p.id;

revoke all on public.debt_balances, public.person_balances from anon;
grant select on public.debt_balances, public.person_balances to authenticated;

-- ---------------------------------------------------------------------------
-- monthly_totals without debt settlements
-- ---------------------------------------------------------------------------

-- Same as before, except that movements in a debt_settlement category ("Cobro
-- de deuda", "Pago de deuda") are neither income nor expense.
create or replace view public.monthly_totals
with (security_invoker = true)
as
with confirmed as (
  select
    t.user_id,
    public.effective_budget_month(t.type, t.occurred_on, t.budget_month, c.is_refund) as month,
    case when t.type = 'income' and c.is_refund then 'refund' else t.type end as type,
    t.account_id,
    t.category_id,
    t.amount_cents,
    t.refund_splits
  from public.transactions t
  left join public.categories c on c.id = t.category_id
  where t.status = 'confirmed'
    and t.type in ('expense', 'income')
    and c.role is distinct from 'debt_settlement'
),
amounts as (
  -- Expenses and incomes.
  select user_id, month, type, account_id, category_id, amount_cents as cents
  from confirmed
  where type <> 'refund'
  union all
  -- Split part of refunds, per expense category.
  select r.user_id, r.month, 'refund', r.account_id, (s.value ->> 'category_id')::uuid,
         (s.value ->> 'amount_cents')::bigint
  from confirmed r
  cross join lateral jsonb_array_elements(r.refund_splits) s
  where r.type = 'refund'
  union all
  -- Unassigned part of refunds.
  select r.user_id, r.month, 'refund', r.account_id, null::uuid,
         r.amount_cents - coalesce((
           select sum((s.value ->> 'amount_cents')::bigint)
           from jsonb_array_elements(r.refund_splits) s
         ), 0)
  from confirmed r
  where r.type = 'refund'
)
select user_id, month, type, account_id, category_id, sum(cents)::bigint as total_cents
from amounts
where cents <> 0
group by 1, 2, 3, 4, 5;

-- ---------------------------------------------------------------------------
-- save_transaction: a movement with its shares and payments in one write
-- ---------------------------------------------------------------------------

-- p_id NULL inserts a manual movement; otherwise updates it with the keys
-- present in p_tx (type, amount_cents, occurred_on, account_id, to_account_id,
-- category_id, description, note, budget_month, refund_splits, status).
-- p_from_status: the update only applies while the movement has that status
-- (confirming from review).
-- p_shares (expenses): [{person_id, amount_cents}] replaces who owes part of it.
-- p_payments: [{debt_id, amount_cents}] replaces the debts this movement pays.
-- NULL leaves shares or payments as they are. Paying debts of a single person
-- from a movement with a merchant remembers that sender for the person.
-- security invoker: RLS applies to every row it touches.
create or replace function public.save_transaction(
  p_id uuid,
  p_tx jsonb,
  p_shares jsonb default null,
  p_payments jsonb default null,
  p_from_status text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  t public.transactions;
  v_person uuid;
begin
  if p_shares is not null and jsonb_typeof(p_shares) <> 'array' then
    raise exception 'shares must be an array' using errcode = '22023';
  end if;
  if p_payments is not null and jsonb_typeof(p_payments) <> 'array' then
    raise exception 'payments must be an array' using errcode = '22023';
  end if;

  -- First take away the shares and payments that are no longer there, so the
  -- movement can then change (e.g. an expense that stops being shared).
  if p_id is not null and p_shares is not null then
    if exists (
      select 1 from public.debts d
      join public.debt_payments p on p.debt_id = d.id
      where d.transaction_id = p_id
        and d.person_id not in (
          select (s ->> 'person_id')::uuid from jsonb_array_elements(p_shares) s
        )
    ) then
      raise exception 'a share that has payments cannot be removed'
        using errcode = '23503', constraint = 'debts_paid_share';
    end if;

    delete from public.debts d
    where d.transaction_id = p_id
      and d.person_id not in (
        select (s ->> 'person_id')::uuid from jsonb_array_elements(p_shares) s
      );
  end if;

  if p_id is not null and p_payments is not null then
    delete from public.debt_payments p
    where p.transaction_id = p_id
      and p.debt_id not in (
        select (s ->> 'debt_id')::uuid from jsonb_array_elements(p_payments) s
      );
  end if;

  if p_id is null then
    insert into public.transactions (
      type, amount_cents, occurred_on, account_id, to_account_id, category_id,
      description, note, budget_month, refund_splits, status, source
    ) values (
      p_tx ->> 'type',
      (p_tx ->> 'amount_cents')::bigint,
      coalesce((p_tx ->> 'occurred_on')::date, current_date),
      (p_tx ->> 'account_id')::uuid,
      (p_tx ->> 'to_account_id')::uuid,
      (p_tx ->> 'category_id')::uuid,
      p_tx ->> 'description',
      p_tx ->> 'note',
      (p_tx ->> 'budget_month')::date,
      coalesce(p_tx -> 'refund_splits', '[]'::jsonb),
      coalesce(p_tx ->> 'status', 'confirmed'),
      'manual'
    )
    returning id into v_id;
  else
    update public.transactions x set
      type          = case when p_tx ? 'type' then p_tx ->> 'type' else x.type end,
      amount_cents  = case when p_tx ? 'amount_cents' then (p_tx ->> 'amount_cents')::bigint else x.amount_cents end,
      occurred_on   = case when p_tx ? 'occurred_on' then (p_tx ->> 'occurred_on')::date else x.occurred_on end,
      account_id    = case when p_tx ? 'account_id' then (p_tx ->> 'account_id')::uuid else x.account_id end,
      to_account_id = case when p_tx ? 'to_account_id' then (p_tx ->> 'to_account_id')::uuid else x.to_account_id end,
      category_id   = case when p_tx ? 'category_id' then (p_tx ->> 'category_id')::uuid else x.category_id end,
      description   = case when p_tx ? 'description' then p_tx ->> 'description' else x.description end,
      note          = case when p_tx ? 'note' then p_tx ->> 'note' else x.note end,
      budget_month  = case when p_tx ? 'budget_month' then (p_tx ->> 'budget_month')::date else x.budget_month end,
      refund_splits = case when p_tx ? 'refund_splits' then p_tx -> 'refund_splits' else x.refund_splits end,
      status        = case when p_tx ? 'status' then p_tx ->> 'status' else x.status end
    where x.id = p_id
      and (p_from_status is null or x.status = p_from_status)
    returning x.id into v_id;

    if v_id is null then
      raise exception 'movement not found or already reviewed'
        using errcode = 'P0002';
    end if;
  end if;

  select * into t from public.transactions where id = v_id;

  if p_shares is not null then
    insert into public.debts (person_id, direction, amount_cents, occurred_on, transaction_id)
    select (s ->> 'person_id')::uuid, 'owed_to_me', (s ->> 'amount_cents')::bigint, t.occurred_on, v_id
    from jsonb_array_elements(p_shares) s
    on conflict (transaction_id, person_id)
      do update set amount_cents = excluded.amount_cents, occurred_on = excluded.occurred_on;
  end if;

  -- Shares follow the date of their expense.
  update public.debts d set occurred_on = t.occurred_on
  where d.transaction_id = v_id and d.occurred_on <> t.occurred_on;

  if p_payments is not null then
    insert into public.debt_payments (debt_id, transaction_id, amount_cents)
    select (s ->> 'debt_id')::uuid, v_id, (s ->> 'amount_cents')::bigint
    from jsonb_array_elements(p_payments) s
    on conflict (debt_id, transaction_id) do update set amount_cents = excluded.amount_cents;

    if t.merchant is not null and btrim(t.merchant) <> '' then
      select min(d.person_id::text)::uuid into v_person
      from public.debt_payments p join public.debts d on d.id = p.debt_id
      where p.transaction_id = v_id
      having count(distinct d.person_id) = 1;

      if v_person is not null then
        insert into public.person_senders (sender_key, person_id)
        values (lower(btrim(t.merchant)), v_person)
        on conflict (user_id, sender_key) do nothing;
      end if;
    end if;
  end if;

  return v_id;
end;
$$;

-- The check_* helpers keep their default EXECUTE: the triggers run as the
-- user and call them. They only raise errors over rows RLS lets the user see.

revoke execute on function public.save_transaction(uuid, jsonb, jsonb, jsonb, text) from public, anon;
grant execute on function public.save_transaction(uuid, jsonb, jsonb, jsonb, text) to authenticated;
