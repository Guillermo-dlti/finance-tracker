-- One payment for several debts of different kinds, with money left over
-- (docs/pagos-plan.md). A movement has one category; when a person pays debts
-- of both kinds at once, or pays more than they owe, parts of the income count
-- somewhere else:
--
--   income_parts: [{category_id, amount_cents, budget_month?}]
--
-- The movement's own category covers what the parts leave: the refund when it
-- pays shared expenses (refund_splits still says to which), "Cobro de deuda"
-- when it only pays debts without a movement. A part is either the "Cobro de
-- deuda" of a mixed payment or the leftover, in a regular income category.
-- Every part follows the rules its category already had; [] changes nothing.

alter table public.transactions
  add column income_parts jsonb not null default '[]'::jsonb,
  add constraint transactions_income_parts_array check (jsonb_typeof(income_parts) = 'array');

-- What the parts of an income add up to.
create or replace function public.income_parts_total(p_parts jsonb)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select coalesce(sum((p.value ->> 'amount_cents')::bigint), 0)::bigint
  from jsonb_array_elements(p_parts) p
$$;

-- ---------------------------------------------------------------------------
-- Validation of the parts
-- ---------------------------------------------------------------------------

create or replace function public.transactions_check_income_parts()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_item jsonb;
  v_category_id uuid;
  v_amount numeric;
  v_month date;
  v_kind text;
  v_is_refund boolean;
  v_role text;
  v_owner uuid;
  v_seen uuid[] := '{}';
  v_total numeric := 0;
  v_split numeric;
begin
  if new.income_parts = '[]'::jsonb then
    return new;
  end if;

  if new.type <> 'income' or new.amount_cents is null or new.category_id is null then
    raise exception 'only an income with amount and category has income parts'
      using errcode = '23514', constraint = 'transactions_income_parts_income';
  end if;

  for v_item in select value from jsonb_array_elements(new.income_parts)
  loop
    if jsonb_typeof(v_item) is distinct from 'object'
      or jsonb_typeof(v_item -> 'category_id') is distinct from 'string'
      or jsonb_typeof(v_item -> 'amount_cents') is distinct from 'number'
      or coalesce(jsonb_typeof(v_item -> 'budget_month'), 'null') not in ('string', 'null')
      or v_item - array['category_id', 'amount_cents', 'budget_month'] <> '{}'::jsonb then
      raise exception 'each income part needs category_id, amount_cents and maybe budget_month'
        using errcode = '23514', constraint = 'transactions_income_parts_shape';
    end if;

    begin
      v_category_id := (v_item ->> 'category_id')::uuid;
      v_month := (v_item ->> 'budget_month')::date;
    exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
      raise exception 'an income part has a wrong category_id or budget_month'
        using errcode = '23514', constraint = 'transactions_income_parts_shape';
    end;

    v_amount := (v_item ->> 'amount_cents')::numeric;
    if v_amount <= 0 or v_amount <> trunc(v_amount) then
      raise exception 'income parts must be positive whole cents (got %)', v_amount
        using errcode = '23514', constraint = 'transactions_income_parts_positive';
    end if;

    if v_category_id = new.category_id or v_category_id = any (v_seen) then
      raise exception 'a category appears twice in the income parts'
        using errcode = '23514', constraint = 'transactions_income_parts_unique';
    end if;
    v_seen := v_seen || v_category_id;

    select c.kind, c.is_refund, c.role, c.user_id into v_kind, v_is_refund, v_role, v_owner
    from public.categories c where c.id = v_category_id;
    if v_owner is distinct from new.user_id then
      raise exception 'income part category does not exist'
        using errcode = '23503', constraint = 'transactions_income_parts_category';
    end if;
    -- A refund is always the movement's own category: only there it can be split.
    if v_kind <> 'income' or v_is_refund then
      raise exception 'an income part goes to an income category that is not a refund'
        using errcode = '23514', constraint = 'transactions_income_parts_kind';
    end if;

    -- Same window as transactions.budget_month.
    if v_month is not null and (
      v_role is not null
      or extract(day from v_month) <> 1
      or v_month < (date_trunc('month', new.occurred_on::timestamp) - interval '1 month')::date
      or v_month > (date_trunc('month', new.occurred_on::timestamp) + interval '1 month')::date
    ) then
      raise exception 'the budget month of an income part is out of range'
        using errcode = '23514', constraint = 'transactions_budget_month_check';
    end if;

    v_total := v_total + v_amount;
  end loop;

  if v_total >= new.amount_cents then
    raise exception 'the income parts (%) take the whole movement (%)', v_total, new.amount_cents
      using errcode = '23514', constraint = 'transactions_income_parts_total';
  end if;

  select coalesce(sum((s.value ->> 'amount_cents')::numeric), 0) into v_split
  from jsonb_array_elements(new.refund_splits) s;
  if v_split + v_total > new.amount_cents then
    raise exception 'the split (%) is more than the refund (%)', v_split, new.amount_cents - v_total
      using errcode = '23514', constraint = 'transactions_refund_splits_total';
  end if;

  return new;
end;
$$;

-- Named to run after transactions_check_refund_splits (triggers go by name),
-- which validates the shape of the splits added up here.
create trigger transactions_income_parts_check
  before insert or update of type, category_id, amount_cents, occurred_on, refund_splits, income_parts, user_id
  on public.transactions
  for each row execute function public.transactions_check_income_parts();

-- income_parts has no foreign key either: a category used in one is archived,
-- not deleted.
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
  if exists (
    select 1 from public.transactions t
    where t.user_id = old.user_id
      and t.income_parts @> jsonb_build_array(jsonb_build_object('category_id', old.id::text))
  ) then
    raise exception 'category % is used in an income part', old.id
      using errcode = '23503', constraint = 'transactions_income_parts_category';
  end if;
  return old;
end;
$$;

-- ---------------------------------------------------------------------------
-- Payments of debts: each kind of debt out of its own part
-- ---------------------------------------------------------------------------

-- As before, but a debt without a movement may also be paid by the "Cobro de
-- deuda" part of a movement whose own category is the refund.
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
      t.type = 'income' and (
        v_role is not distinct from 'debt_settlement'
        or exists (
          select 1 from jsonb_array_elements(t.income_parts) p
          join public.categories c on c.id = (p.value ->> 'category_id')::uuid
          where c.role = 'debt_settlement'
        )
      )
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

-- As before, plus: payments of shared expenses fit in the refund, and a "Cobro
-- de deuda" part is exactly what the debts without a movement get, so no money
-- leaves the budget without a debt behind it.
create or replace function public.check_transaction_debt_totals(p_transaction_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  t public.transactions;
  v_shares bigint;
  v_paid bigint;
  v_paid_refund bigint;
  v_own bigint;
  v_own_role text;
  v_settlement_part bigint;
begin
  select * into t from public.transactions where id = p_transaction_id;
  if not found then
    return;
  end if;

  select coalesce(sum(d.amount_cents), 0) into v_shares
  from public.debts d where d.transaction_id = p_transaction_id;
  if v_shares > 0 and v_shares > coalesce(t.amount_cents, 0) then
    raise exception 'people owe more (%) than the expense (%)', v_shares, t.amount_cents
      using errcode = '23514', constraint = 'debts_shares_total';
  end if;

  select coalesce(sum(p.amount_cents), 0),
         coalesce(sum(p.amount_cents) filter (where d.transaction_id is not null), 0)
  into v_paid, v_paid_refund
  from public.debt_payments p join public.debts d on d.id = p.debt_id
  where p.transaction_id = p_transaction_id;
  if v_paid > 0 and v_paid > coalesce(t.amount_cents, 0) then
    raise exception 'the movement pays more (%) than its amount (%)', v_paid, t.amount_cents
      using errcode = '23514', constraint = 'debt_payments_transaction_total';
  end if;

  if t.income_parts = '[]'::jsonb then
    return;
  end if;

  v_own := t.amount_cents - public.income_parts_total(t.income_parts);
  select c.role into v_own_role from public.categories c where c.id = t.category_id;
  select coalesce(sum((p.value ->> 'amount_cents')::bigint), 0) into v_settlement_part
  from jsonb_array_elements(t.income_parts) p
  join public.categories c on c.id = (p.value ->> 'category_id')::uuid
  where c.role = 'debt_settlement';

  if v_paid_refund > v_own
    or (v_own_role is not distinct from 'debt_settlement' and v_paid - v_paid_refund <> v_own)
    or (v_own_role is distinct from 'debt_settlement' and v_paid - v_paid_refund <> v_settlement_part) then
    raise exception 'the parts of the payment do not match the debts it pays'
      using errcode = '23514', constraint = 'debt_payments_parts';
  end if;
end;
$$;

drop trigger transactions_check_debts on public.transactions;
create trigger transactions_check_debts
  after update of type, status, category_id, amount_cents, income_parts on public.transactions
  for each row execute function public.transactions_check_debts();

drop trigger transactions_check_debt_totals on public.transactions;
create constraint trigger transactions_check_debt_totals
  after insert or update of amount_cents, category_id, income_parts on public.transactions
  deferrable initially deferred
  for each row execute function public.transactions_check_debt_totals();

-- ---------------------------------------------------------------------------
-- monthly_totals: every portion with the rules of its own category
-- ---------------------------------------------------------------------------

create or replace view public.monthly_totals
with (security_invoker = true)
as
with portions as (
  -- The movement, less its parts.
  select t.user_id, t.type as tx_type, t.occurred_on, t.budget_month, t.account_id, t.category_id,
         t.amount_cents - public.income_parts_total(t.income_parts) as amount_cents,
         t.refund_splits
  from public.transactions t
  where t.status = 'confirmed' and t.type in ('expense', 'income')
  union all
  -- The parts, each one in its category and month.
  select t.user_id, t.type, t.occurred_on, (p.value ->> 'budget_month')::date, t.account_id,
         (p.value ->> 'category_id')::uuid, (p.value ->> 'amount_cents')::bigint, '[]'::jsonb
  from public.transactions t
  cross join lateral jsonb_array_elements(t.income_parts) p
  where t.status = 'confirmed' and t.type = 'income'
),
confirmed as (
  select
    t.user_id,
    public.effective_budget_month(t.tx_type, t.occurred_on, t.budget_month, c.is_refund) as month,
    case when t.tx_type = 'income' and c.is_refund then 'refund' else t.tx_type end as type,
    t.account_id,
    t.category_id,
    t.amount_cents,
    t.refund_splits
  from portions t
  left join public.categories c on c.id = t.category_id
  where c.role is distinct from 'debt_settlement'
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
-- save_transaction takes the parts
-- ---------------------------------------------------------------------------

-- A new argument is a new signature: drop the old one so calls by name are
-- not ambiguous. Calls without the new argument work as before.
drop function public.save_transaction(uuid, jsonb, jsonb, jsonb, text, boolean);

-- p_id NULL inserts a manual movement; otherwise updates it with the keys
-- present in p_tx (type, amount_cents, occurred_on, account_id, to_account_id,
-- category_id, description, note, budget_month, refund_splits, status).
-- p_from_status: the update only applies while the movement has that status
-- (confirming from review).
-- p_shares (expenses): [{person_id, amount_cents}] replaces who owes part of it.
-- p_payments: [{debt_id, amount_cents}] replaces the debts this movement pays.
-- NULL leaves shares or payments as they are.
-- p_remember_sender: when the movement has a merchant and pays debts of a
-- single person, remember that sender for the person, in place of whoever it
-- was remembered for before. The app asks first ("Recordar esta cuenta").
-- p_income_parts: replaces the parts of the income that count in another
-- category; NULL leaves them as they are. Its own argument, not a key of p_tx,
-- so that a database without it refuses the call instead of losing the parts.
-- security invoker: RLS applies to every row it touches.
create or replace function public.save_transaction(
  p_id uuid,
  p_tx jsonb,
  p_shares jsonb default null,
  p_payments jsonb default null,
  p_from_status text default null,
  p_remember_sender boolean default false,
  p_income_parts jsonb default null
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
      description, note, budget_month, refund_splits, income_parts, status, source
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
      coalesce(p_income_parts, '[]'::jsonb),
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
      income_parts  = coalesce(p_income_parts, x.income_parts),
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

    if p_remember_sender and t.merchant is not null and btrim(t.merchant) <> '' then
      select min(d.person_id::text)::uuid into v_person
      from public.debt_payments p join public.debts d on d.id = p.debt_id
      where p.transaction_id = v_id
      having count(distinct d.person_id) = 1;

      if v_person is not null then
        -- person_senders has no UPDATE grant: replace by delete and insert.
        delete from public.person_senders s
        where s.sender_key = lower(btrim(t.merchant)) and s.person_id <> v_person;
        insert into public.person_senders (sender_key, person_id)
        values (lower(btrim(t.merchant)), v_person)
        on conflict (user_id, sender_key) do nothing;
      end if;
    end if;
  end if;

  return v_id;
end;
$$;

revoke execute on function public.save_transaction(uuid, jsonb, jsonb, jsonb, text, boolean, jsonb) from public, anon;
grant execute on function public.save_transaction(uuid, jsonb, jsonb, jsonb, text, boolean, jsonb) to authenticated;
