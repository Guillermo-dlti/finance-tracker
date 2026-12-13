-- Budget month for incomes, refund categories and SPEI payment concept.
--
-- Budget month: each confirmed transaction counts towards a month of the
-- budget. Expenses count on their date. Incomes that arrive in the last 5
-- days of a month count for the next one (the salary arrives on the last
-- business day and is for the next month). Refunds count on their date.
-- transactions.budget_month overrides it for incomes; NULL means automatic.
--
-- Refunds: incomes in a category marked is_refund are not income for the
-- budget. They are subtracted from spending, and from the covered expense
-- category when covers_category_id is set. Account balances do not change:
-- a refund is still an income into its account.

-- ---------------------------------------------------------------------------
-- categories.is_refund
-- ---------------------------------------------------------------------------

alter table public.categories
  add column is_refund boolean not null default false,
  add constraint categories_refund_only_income check (not is_refund or kind = 'income');

-- The default "Reembolso" category becomes a refund category, for every user.
update public.categories set is_refund = true where kind = 'income' and name = 'Reembolso';

create or replace function public.create_default_categories(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.categories (user_id, kind, name, icon, color, sort_order, is_refund)
  values
    (p_user_id, 'expense', 'Comida',          '🍽️', '#ea580c', 10, false),
    (p_user_id, 'expense', 'Súper',           '🛒', '#16a34a', 20, false),
    (p_user_id, 'expense', 'Transporte',      '🚌', '#2563eb', 30, false),
    (p_user_id, 'expense', 'Gasolina',        '⛽', '#0891b2', 40, false),
    (p_user_id, 'expense', 'Casa',            '🏠', '#9333ea', 50, false),
    (p_user_id, 'expense', 'Servicios',       '💡', '#ca8a04', 60, false),
    (p_user_id, 'expense', 'Salud',           '🩺', '#dc2626', 70, false),
    (p_user_id, 'expense', 'Ropa',            '👕', '#db2777', 80, false),
    (p_user_id, 'expense', 'Entretenimiento', '🎬', '#7c3aed', 90, false),
    (p_user_id, 'expense', 'Suscripciones',   '📺', '#4f46e5', 100, false),
    (p_user_id, 'expense', 'Educación',       '📚', '#0d9488', 110, false),
    (p_user_id, 'expense', 'Regalos',         '🎁', '#e11d48', 120, false),
    (p_user_id, 'expense', 'Otros',           '📦', '#6b7280', 130, false),
    (p_user_id, 'income',  'Sueldo',          '💼', '#15803d', 10, false),
    (p_user_id, 'income',  'Reembolso',       '↩️', '#0284c7', 20, true),
    (p_user_id, 'income',  'Intereses',       '📈', '#0f766e', 30, false),
    (p_user_id, 'income',  'Otros ingresos',  '💰', '#65a30d', 40, false)
  on conflict (user_id, kind, name) do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- transactions: budget_month, covers_category_id, concept
-- ---------------------------------------------------------------------------

alter table public.transactions
  -- Incomes only. NULL = automatic (see effective_budget_month). At most one
  -- month before or after the month of occurred_on.
  add column budget_month date,
  -- Refunds only: the expense category the refund covers.
  add column covers_category_id uuid,
  -- SPEI payment concept as the bank wrote it, to suggest the category.
  add column concept text,
  add constraint transactions_budget_month_check check (
    budget_month is null or (
      type = 'income'
      and extract(day from budget_month) = 1
      and budget_month between (date_trunc('month', occurred_on::timestamp) - interval '1 month')::date
                           and (date_trunc('month', occurred_on::timestamp) + interval '1 month')::date
    )
  ),
  add constraint transactions_covers_category_fk foreign key (covers_category_id, user_id)
    references public.categories (id, user_id) on delete no action,
  add constraint transactions_concept_length check (char_length(concept) <= 200);

create index transactions_covers_category_idx on public.transactions (covers_category_id)
  where covers_category_id is not null;

-- Category suggestion by sender and payment concept.
create index transactions_user_merchant_concept_idx
  on public.transactions (user_id, lower(merchant), lower(concept))
  where merchant is not null and concept is not null;

-- A covered category needs a refund income, and must be an expense category.
create or replace function public.transactions_check_covers_category()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_is_refund boolean;
  v_covered_kind text;
begin
  if new.covers_category_id is null then
    return new;
  end if;
  select c.is_refund into v_is_refund from public.categories c where c.id = new.category_id;
  if new.type <> 'income' or v_is_refund is not true then
    raise exception 'only refunds can cover an expense category'
      using errcode = '23514', constraint = 'transactions_covers_requires_refund';
  end if;
  select c.kind into v_covered_kind from public.categories c where c.id = new.covers_category_id;
  if v_covered_kind is distinct from 'expense' then
    raise exception 'the covered category must be an expense category (got %)', v_covered_kind
      using errcode = '23514', constraint = 'transactions_covers_expense_category';
  end if;
  return new;
end;
$$;

create trigger transactions_check_covers_category
  before insert or update of type, category_id, covers_category_id on public.transactions
  for each row execute function public.transactions_check_covers_category();

-- ---------------------------------------------------------------------------
-- Budget month and monthly totals
-- ---------------------------------------------------------------------------

-- First day of the budget month a transaction counts towards.
create or replace function public.effective_budget_month(
  p_type text,
  p_occurred_on date,
  p_budget_month date,
  p_is_refund boolean
)
returns date
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    p_budget_month,
    case
      when p_type = 'income'
        and not coalesce(p_is_refund, false)
        -- Last 5 days of the month: from (last day - 4) to the last day.
        and p_occurred_on > (date_trunc('month', p_occurred_on::timestamp) + interval '1 month')::date - 6
      then (date_trunc('month', p_occurred_on::timestamp) + interval '1 month')::date
      else date_trunc('month', p_occurred_on::timestamp)::date
    end
  )
$$;

-- Confirmed totals per budget month, account and category:
--   expense: category_id is the expense category
--   income:  incomes that are not refunds
--   refund:  category_id is the covered expense category (or NULL)
-- Transfers are left out: they are neither income nor expense.
drop view public.monthly_totals;

create view public.monthly_totals
with (security_invoker = true)
as
select
  t.user_id,
  public.effective_budget_month(t.type, t.occurred_on, t.budget_month, c.is_refund) as month,
  case when t.type = 'income' and c.is_refund then 'refund' else t.type end as type,
  t.account_id,
  case when t.type = 'income' and c.is_refund then t.covers_category_id else t.category_id end
    as category_id,
  sum(t.amount_cents)::bigint as total_cents
from public.transactions t
left join public.categories c on c.id = t.category_id
where t.status = 'confirmed'
  and t.type in ('expense', 'income')
group by 1, 2, 3, 4, 5;

revoke all on public.monthly_totals from anon;
grant select on public.monthly_totals to authenticated;
