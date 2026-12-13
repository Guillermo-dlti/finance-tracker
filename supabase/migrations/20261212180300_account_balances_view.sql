-- Current balance per account, from confirmed transactions only.
--
-- inflow = incomes + incoming transfers - expenses - outgoing transfers
-- cash / debit: balance = initial + inflow
-- credit:       debt    = initial - inflow   (expenses raise it, payments lower it)
--
-- security_invoker makes the view run with the caller's permissions, so the
-- RLS policies of accounts and transactions still apply.

create view public.account_balances
with (security_invoker = true)
as
select
  a.id as account_id,
  a.user_id,
  (
    case
      when a.type = 'credit' then a.initial_balance_cents - coalesce(f.inflow, 0)
      else a.initial_balance_cents + coalesce(f.inflow, 0)
    end
  )::bigint as balance_cents
from public.accounts a
left join lateral (
  select sum(
    case
      when t.to_account_id = a.id then t.amount_cents
      when t.type = 'income' then t.amount_cents
      else -t.amount_cents
    end
  ) as inflow
  from public.transactions t
  where t.status = 'confirmed'
    and (t.account_id = a.id or t.to_account_id = a.id)
) f on true;

revoke all on public.account_balances from anon;
grant select on public.account_balances to authenticated;
