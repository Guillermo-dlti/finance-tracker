import { creditPeriodCharges } from '../../lib/balances'
import { previousCreditPeriod, type Period } from '../../lib/dates'
import type { Account, ReviewTransaction, Transaction } from '../../lib/types'

/**
 * A card payment imported from Gmail: a transfer to a credit card that came
 * without amount, so the amount is suggested on review.
 */
export function isCardPaymentWithoutAmount(t: ReviewTransaction, card: Account | undefined) {
  return t.type === 'transfer' && t.amount_cents === null && card?.type === 'credit'
}

/** Billing period the payment pays: the last one closed before the payment date. */
export function paidPeriod(paymentDate: string, card: Account): Period | null {
  if (card.statement_day === null) return null
  return previousCreditPeriod(paymentDate, card.statement_day)
}

/** Charges of the closed period (confirmed only), or null if nothing to pay. */
export function suggestedPaymentCents(
  transactions: Transaction[],
  card: Account,
  period: Period,
): number | null {
  const total = creditPeriodCharges(transactions, card.id, period)
  return total > 0 ? total : null
}
