-- Phase 7: remembering a sender becomes a choice. Linking a payment to a
-- person used to remember its sender (SPEI merchant) silently, the first time
-- only. Now the app shows "Recordar esta cuenta para {persona}" and passes the
-- answer; it starts off when the sender is remembered for someone else or has
-- movements that are not debt payments (an allowance from a parent), which
-- sender_other_movements counts.

-- A new argument is a new signature: drop the old one so calls by name are
-- not ambiguous.
drop function public.save_transaction(uuid, jsonb, jsonb, jsonb, text);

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
-- security invoker: RLS applies to every row it touches.
create or replace function public.save_transaction(
  p_id uuid,
  p_tx jsonb,
  p_shares jsonb default null,
  p_payments jsonb default null,
  p_from_status text default null,
  p_remember_sender boolean default false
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

revoke execute on function public.save_transaction(uuid, jsonb, jsonb, jsonb, text, boolean) from public, anon;
grant execute on function public.save_transaction(uuid, jsonb, jsonb, jsonb, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- sender_other_movements: confirmed movements of a sender that pay no debt
-- ---------------------------------------------------------------------------

-- p_sender_key: lower(btrim(merchant)). p_exclude: the movement being linked.
-- security invoker: counts only the user's own movements.
create or replace function public.sender_other_movements(
  p_sender_key text,
  p_exclude uuid default null
)
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select count(*)::integer
  from public.transactions t
  where t.status = 'confirmed'
    and t.merchant is not null
    and lower(btrim(t.merchant)) = p_sender_key
    and t.id is distinct from p_exclude
    and not exists (select 1 from public.debt_payments p where p.transaction_id = t.id);
$$;

revoke execute on function public.sender_other_movements(text, uuid) from public, anon;
grant execute on function public.sender_other_movements(text, uuid) to authenticated;
