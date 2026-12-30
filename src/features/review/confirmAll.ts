import type { ConfirmReviewInput } from '../../data/review'
import type { RememberCard } from '../../data/shortcuts'
import { parseAmountToCents } from '../../lib/money'
import type { Category, ReviewTransaction } from '../../lib/types'
import { resolveBudgetMonth } from '../transactions/budgetMonth'
import { planLeftover, type LeftoverDraft } from '../transactions/refundLeftover'
import { splitsToDb, type SplitRow } from '../transactions/refundSplits'

/** What a review card confirms with, without the transaction id. */
export type ReviewFields = Omit<ConfirmReviewInput, 'id'>

/** The values a review card shows, edited or not. */
export interface ReviewValues {
  amount: string
  categoryId: string
  budgetMonth: string | null
  splitRows: SplitRow[]
  /** Where what the split leaves of a refund goes. */
  leftover: LeftoverDraft
  /** The account chosen on the card, when the movement arrived without one. */
  accountId?: string
  /** Map its Wallet card to that account too. */
  rememberCard?: RememberCard
}

/**
 * Checks a card's values and builds what to confirm it with, or says what is
 * missing. `category` is the chosen one (undefined when none or unknown).
 */
export function reviewFields(
  t: ReviewTransaction,
  values: ReviewValues,
  category: Category | undefined,
  categories: Category[],
): { fields: ReviewFields } | { error: string } {
  const cents = parseAmountToCents(values.amount)
  if (!cents || cents <= 0) return { error: 'Escribe un monto mayor a cero.' }
  const isTransfer = t.type === 'transfer'
  if (!t.account_id && !values.accountId) return { error: 'Elige una cuenta.' }
  if (!isTransfer && !values.categoryId) return { error: 'Elige una categoría.' }
  const isRefund = t.type === 'income' && Boolean(category?.is_refund)
  const split = isRefund ? splitsToDb(values.splitRows, cents) : { splits: [] }
  if ('error' in split) return { error: split.error }
  const left = planLeftover(values.leftover, {
    isRefund,
    amountCents: cents,
    splitRows: values.splitRows,
    date: t.occurred_on,
    categories,
  }).result
  if ('error' in left) return { error: left.error }
  return {
    fields: {
      amount_cents: cents,
      category_id: isTransfer ? null : values.categoryId,
      budget_month:
        t.type === 'income' ? resolveBudgetMonth(t.occurred_on, isRefund, values.budgetMonth) : null,
      refund_splits: split.splits,
      ...(left.parts.length > 0 ? { income_parts: left.parts } : {}),
      ...(t.account_id ? {} : { account_id: values.accountId }),
      ...(values.rememberCard ? { remember_card: values.rememberCard } : {}),
    },
  }
}

/**
 * Cards that "Confirmar todos" confirms: the ones whose values on screen are
 * complete (`ready`, by transaction id), except possible duplicates and cards
 * asking "¿Es el pago de…?" (`asking`), which need a decision of their own.
 */
export function confirmableReviews(
  items: ReviewTransaction[],
  ready: Map<string, ReviewFields>,
  asking: ReadonlySet<string> = new Set(),
): ConfirmReviewInput[] {
  const result: ConfirmReviewInput[] = []
  for (const t of items) {
    if (t.possible_duplicate_of || asking.has(t.id)) continue
    const fields = ready.get(t.id)
    if (fields) result.push({ id: t.id, ...fields })
  }
  return result
}
