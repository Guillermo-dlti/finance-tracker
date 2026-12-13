import type { Period } from './dates'
import type { Transaction } from './types'

type TxLike = Pick<
  Transaction,
  'type' | 'amount_cents' | 'status' | 'account_id' | 'occurred_on'
>

export interface MonthSummary {
  incomeCents: number
  expenseCents: number
  balanceCents: number
}

/** Income and expenses of a set of transactions. Transfers are ignored. */
export function summarize(transactions: TxLike[]): MonthSummary {
  let incomeCents = 0
  let expenseCents = 0
  for (const t of transactions) {
    if (t.status !== 'confirmed') continue
    if (t.type === 'income') incomeCents += t.amount_cents
    else if (t.type === 'expense') expenseCents += t.amount_cents
  }
  return { incomeCents, expenseCents, balanceCents: incomeCents - expenseCents }
}

/**
 * Net charges on a credit card within a billing period: expenses minus
 * incomes (refunds). Transfers (card payments) are not subtracted.
 */
export function creditPeriodCharges(
  transactions: TxLike[],
  accountId: string,
  period: Period,
): number {
  let total = 0
  for (const t of transactions) {
    if (t.status !== 'confirmed' || t.account_id !== accountId) continue
    if (t.occurred_on < period.start || t.occurred_on > period.end) continue
    if (t.type === 'expense') total += t.amount_cents
    else if (t.type === 'income') total -= t.amount_cents
  }
  return total
}
