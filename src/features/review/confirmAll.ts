import type { ConfirmReviewInput } from '../../data/review'
import type { Category, ReviewTransaction } from '../../lib/types'
import { budgetMonthFromDb, resolveBudgetMonth } from '../transactions/budgetMonth'
import { splitRowsFromDb, splitsToDb } from '../transactions/refundSplits'

/**
 * Imported transactions that can be confirmed as they were stored, without
 * opening them: they have an amount and a category (transfers need none) and
 * are not flagged as a possible duplicate. Returns what to confirm each one
 * with, the same values the card would send untouched.
 */
export function confirmableReviews(
  items: ReviewTransaction[],
  categoriesById: Map<string, Category>,
): ConfirmReviewInput[] {
  const result: ConfirmReviewInput[] = []
  for (const t of items) {
    if (t.possible_duplicate_of) continue
    const cents = t.amount_cents
    if (!cents || cents <= 0) continue
    const isTransfer = t.type === 'transfer'
    const category = t.category_id ? categoriesById.get(t.category_id) : undefined
    if (!isTransfer && !category) continue
    const isRefund = t.type === 'income' && Boolean(category?.is_refund)
    const split = isRefund ? splitsToDb(splitRowsFromDb(t.refund_splits), cents) : { splits: [] }
    if ('error' in split) continue
    result.push({
      id: t.id,
      amount_cents: cents,
      category_id: isTransfer ? null : t.category_id,
      budget_month:
        t.type === 'income'
          ? resolveBudgetMonth(t.occurred_on, isRefund, budgetMonthFromDb(t.budget_month))
          : null,
      refund_splits: split.splits,
    })
  }
  return result
}
