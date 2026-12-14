-- Fixed expense categories, refunds split across several expense categories,
-- and ignored import emails.
--
-- Fixed categories: their planned monthly amount is the month's row in
-- budget_category_limits (already per month and copied by
-- ensure_budget_month). The budget reserves max(planned, actual cost).
--
-- Refund splits: a refund can be split across expense categories with an
-- amount each, e.g. 1,500 = 748 to one category + 752 to another. Whatever is
-- not split is "unassigned". The split lives in the transaction row as jsonb so
-- saving a refund and its split is one atomic write from the app and from
-- import-email. It replaces covers_category_id; existing data is migrated.

-- ---------------------------------------------------------------------------
-- categories.is_fixed
-- ---------------------------------------------------------------------------

alter table public.categories
  add column is_fixed boolean not null default false,
  add constraint categories_fixed_only_expense check (not is_fixed or kind = 'expense');

-- ---------------------------------------------------------------------------
-- transactions.refund_splits
-- ---------------------------------------------------------------------------

alter table public.transactions
  -- Refunds only: [{"category_id": uuid, "amount_cents": int}], see the trigger.
  add column refund_splits jsonb not null default '[]'::jsonb,
  add constraint transactions_refund_splits_array check (jsonb_typeof(refund_splits) = 'array');

-- Finds the transactions that split a refund into a category.
create index transactions_refund_splits_idx on public.transactions
  using gin (refund_splits jsonb_path_ops);

-- Validates refund_splits: only refunds, with an amount; each item is an
-- expense category of the same user, once, with a positive whole amount; the
-- items add up to at most the refund amount.
create or replace function public.transactions_check_refund_splits()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_is_refund boolean;
  v_item jsonb;
  v_category_id uuid;
  v_amount numeric;
  v_kind text;
  v_owner uuid;
  v_seen uuid[] := '{}';
  v_total numeric := 0;
begin
  if new.refund_splits = '[]'::jsonb then
    return new;
  end if;

  select c.is_refund into v_is_refund from public.categories c where c.id = new.category_id;
  if new.type <> 'income' or v_is_refund is not true then
    raise exception 'only refunds can be split across expense categories'
      using errcode = '23514', constraint = 'transactions_refund_splits_requires_refund';
  end if;
  if new.amount_cents is null then
    raise exception 'a refund needs an amount before it can be split'
      using errcode = '23514', constraint = 'transactions_refund_splits_amount';
  end if;

  for v_item in select value from jsonb_array_elements(new.refund_splits)
  loop
    if jsonb_typeof(v_item) is distinct from 'object' then
      raise exception 'each split must be an object'
        using errcode = '23514', constraint = 'transactions_refund_splits_shape';
    end if;
    if jsonb_typeof(v_item -> 'category_id') is distinct from 'string'
      or jsonb_typeof(v_item -> 'amount_cents') is distinct from 'number'
      or (select count(*) from jsonb_object_keys(v_item)) <> 2 then
      raise exception 'each split needs exactly category_id and amount_cents'
        using errcode = '23514', constraint = 'transactions_refund_splits_shape';
    end if;

    begin
      v_category_id := (v_item ->> 'category_id')::uuid;
    exception when invalid_text_representation then
      raise exception 'split category_id is not a uuid'
        using errcode = '23514', constraint = 'transactions_refund_splits_shape';
    end;

    v_amount := (v_item ->> 'amount_cents')::numeric;
    if v_amount <= 0 or v_amount <> trunc(v_amount) then
      raise exception 'split amounts must be positive whole cents (got %)', v_amount
        using errcode = '23514', constraint = 'transactions_refund_splits_positive';
    end if;

    if v_category_id = any (v_seen) then
      raise exception 'a category appears twice in the split'
        using errcode = '23514', constraint = 'transactions_refund_splits_unique';
    end if;
    v_seen := v_seen || v_category_id;

    select c.kind, c.user_id into v_kind, v_owner from public.categories c where c.id = v_category_id;
    if v_owner is distinct from new.user_id then
      raise exception 'split category does not exist'
        using errcode = '23503', constraint = 'transactions_refund_splits_category';
    end if;
    if v_kind <> 'expense' then
      raise exception 'a refund can only be split into expense categories (got %)', v_kind
        using errcode = '23514', constraint = 'transactions_refund_splits_expense';
    end if;

    v_total := v_total + v_amount;
  end loop;

  if v_total > new.amount_cents then
    raise exception 'the split (%) is more than the refund (%)', v_total, new.amount_cents
      using errcode = '23514', constraint = 'transactions_refund_splits_total';
  end if;

  return new;
end;
$$;

create trigger transactions_check_refund_splits
  before insert or update of type, category_id, amount_cents, refund_splits, user_id
  on public.transactions
  for each row execute function public.transactions_check_refund_splits();

-- refund_splits has no foreign key: deleting a category used in a split fails,
-- like deleting a category that has transactions (archive it instead). When
-- the whole user is deleted, the cascade removes both, so it is allowed.
-- security definer: it reads auth.users and every transaction of the owner.
create or replace function public.categories_prevent_delete_in_refund_splits()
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
    select 1 from public.transactions t
    where t.user_id = old.user_id
      and t.refund_splits @> jsonb_build_array(jsonb_build_object('category_id', old.id::text))
  ) then
    raise exception 'category % is used in a refund split', old.id
      using errcode = '23503', constraint = 'transactions_refund_splits_category';
  end if;
  return old;
end;
$$;

revoke execute on function public.categories_prevent_delete_in_refund_splits() from public, anon, authenticated;

create trigger categories_prevent_delete_in_refund_splits
  before delete on public.categories
  for each row execute function public.categories_prevent_delete_in_refund_splits();

-- ---------------------------------------------------------------------------
-- Migrate covers_category_id → refund_splits, then drop it
-- ---------------------------------------------------------------------------

-- A covered category with an amount becomes a split of the whole amount. Only
-- rows the new trigger accepts: the category must still be a refund category
-- and the covered one an expense category (both could have been edited since).
update public.transactions t
set refund_splits = jsonb_build_array(
  jsonb_build_object('category_id', t.covers_category_id::text, 'amount_cents', t.amount_cents)
)
from public.categories c, public.categories covered
where c.id = t.category_id
  and covered.id = t.covers_category_id
  and t.type = 'income'
  and c.is_refund
  and covered.kind = 'expense'
  and t.amount_cents is not null
  and t.amount_cents > 0;

-- monthly_totals depends on covers_category_id: recreate it below.
drop view public.monthly_totals;

drop trigger transactions_check_covers_category on public.transactions;
drop function public.transactions_check_covers_category();
drop index public.transactions_covers_category_idx;
alter table public.transactions
  drop constraint transactions_covers_category_fk,
  drop column covers_category_id;

-- ---------------------------------------------------------------------------
-- monthly_totals with split refunds
-- ---------------------------------------------------------------------------

-- Confirmed totals per budget month, account and category:
--   expense: category_id is the expense category (gross spending)
--   income:  incomes that are not refunds
--   refund:  one row per split category, plus category_id NULL for the part
--            of the refunds that is not split ("unassigned")
-- Transfers are left out: they are neither income nor expense.
create view public.monthly_totals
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

revoke all on public.monthly_totals from anon;
grant select on public.monthly_totals to authenticated;

-- ---------------------------------------------------------------------------
-- email_imports: ignored
-- ---------------------------------------------------------------------------

-- ignored: a Santander email that is not a transaction (promotions, notices).
-- Only the subject and date are kept, never the body.
alter table public.email_imports
  drop constraint email_imports_status_check,
  add constraint email_imports_status_check
    check (status in ('imported', 'unrecognized', 'no_account', 'ignored')),
  add constraint email_imports_ignored_without_body check (status <> 'ignored' or body is null);

drop index public.email_imports_unresolved_idx;
create index email_imports_unresolved_idx on public.email_imports (user_id, created_at desc)
  where status in ('unrecognized', 'no_account') and not resolved;
create index email_imports_ignored_idx on public.email_imports (user_id, created_at desc)
  where status = 'ignored';
