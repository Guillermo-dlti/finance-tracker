-- A card payment imported from Gmail has no amount until it is reviewed.
-- Discarding it must keep working, so a NULL amount is also allowed in
-- 'discarded'. A confirmed transaction always needs a positive amount.
-- (A CHECK passes on NULL, hence the explicit IS NOT NULL.)

alter table public.transactions
  drop constraint transactions_amount_positive,
  add constraint transactions_amount_positive check (
    (amount_cents is not null and amount_cents > 0)
    or (amount_cents is null and status in ('pending_review', 'discarded'))
  );
