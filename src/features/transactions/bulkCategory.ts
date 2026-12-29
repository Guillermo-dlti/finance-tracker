import type { Category, Transaction, TransactionInput } from '../../lib/types'

/**
 * Kind shared by every selected transaction, the only case where their
 * category can change together; null when they mix kinds or include a
 * transfer (which has no category).
 */
export function commonCategoryKind(transactions: Transaction[]): 'expense' | 'income' | null {
  const kinds = new Set(transactions.map((t) => t.type))
  if (kinds.size !== 1) return null
  const [kind] = kinds
  return kind === 'transfer' ? null : kind
}

/**
 * What to save when a transaction moves to another category in a bulk
 * change: everything else stays as it is. Refund splits (and what was left of
 * them) only make sense on a refund, and the budget month goes back to automatic when the move turns a
 * refund into a regular income or the other way round (their month options
 * differ).
 */
export function bulkCategoryInput(
  t: Transaction,
  category: Pick<Category, 'id' | 'is_refund'>,
  previous: Pick<Category, 'is_refund'> | undefined,
): TransactionInput & { income_parts?: [] } {
  const wasRefund = Boolean(previous?.is_refund)
  const isRefund = t.type === 'income' && category.is_refund
  return {
    type: t.type,
    amount_cents: t.amount_cents,
    occurred_on: t.occurred_on,
    account_id: t.account_id,
    to_account_id: t.to_account_id,
    category_id: category.id,
    description: t.description,
    note: t.note,
    budget_month: t.type === 'income' && wasRefund === isRefund ? t.budget_month : null,
    refund_splits: isRefund ? t.refund_splits : [],
    // What a refund sent elsewhere comes back with the rest of it.
    ...(wasRefund && !isRefund && t.income_parts?.length ? { income_parts: [] } : {}),
  }
}
