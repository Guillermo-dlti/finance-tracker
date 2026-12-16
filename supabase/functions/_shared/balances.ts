import type { Period } from './dates.ts'

/** The transaction fields creditPeriodCharges needs. */
export interface ChargeLike {
  type: 'expense' | 'income' | 'transfer'
  amount_cents: number | null
  status: string
  account_id: string
  occurred_on: string
}

/**
 * Net charges on a credit card within a billing period: expenses minus
 * incomes (refunds). Transfers (card payments) are not subtracted.
 */
export function creditPeriodCharges(
  transactions: ChargeLike[],
  accountId: string,
  period: Period,
): number {
  let total = 0
  for (const t of transactions) {
    if (t.status !== 'confirmed' || t.account_id !== accountId) continue
    if (t.occurred_on < period.start || t.occurred_on > period.end) continue
    if (t.type === 'expense') total += t.amount_cents ?? 0
    else if (t.type === 'income') total -= t.amount_cents ?? 0
  }
  return total
}
