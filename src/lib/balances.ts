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

export { creditPeriodCharges } from '../../supabase/functions/_shared/balances.ts'
