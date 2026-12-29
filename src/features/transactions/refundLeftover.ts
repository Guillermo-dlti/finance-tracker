// What a refund brings on top of the expenses it pays back: sent to an income
// category (a part of the same movement) or left as "Sin asignar".

import type { Category, IncomePart, Transaction, TransactionStatus } from '../../lib/types'
import {
  defaultSurplusCategoryId,
  surplusCategories,
  surplusFromDb,
  surplusPart,
} from '../people/personPayment'
import { splitTotal, type SplitRow } from './refundSplits'

export interface LeftoverDraft {
  /** "Sin asignar": what is left stays in the refund. */
  keep: boolean
  /** Undefined is the default category. */
  categoryId?: string
  /** "Cuenta para" of what is sent ("YYYY-MM"), null for automatic. */
  month: string | null
}

/**
 * How a movement opens. A saved refund stays as it was saved; a new one, or one
 * in review, sends what is left.
 */
export function leftoverFromDb(
  t:
    | (Pick<Transaction, 'category_id' | 'income_parts'> & {
        amount_cents: number | null
        status: TransactionStatus
      })
    | undefined,
  categories: Category[],
): LeftoverDraft {
  if (!t) return { keep: false, month: null }
  const sent = surplusFromDb({ ...t, amount_cents: t.amount_cents ?? 0 }, [], categories)
  if (sent?.categoryId && sent.categoryId !== t.category_id) {
    return { keep: false, categoryId: sent.categoryId, month: sent.budgetMonth }
  }
  const isRefund = Boolean(categories.find((c) => c.id === t.category_id)?.is_refund)
  return { keep: isRefund && t.status === 'confirmed', month: null }
}

export interface LeftoverPlan {
  /** What the split leaves; 0 when there is nothing to choose. */
  leftCents: number
  options: Category[]
  category: Category | undefined
  result: { parts: IncomePart[] } | { error: string }
}

/**
 * There is something to choose only once part of the refund is assigned to an
 * expense: with nothing assigned, the whole refund is "Sin asignar".
 */
export function planLeftover(
  draft: LeftoverDraft,
  context: {
    isRefund: boolean
    amountCents: number | null
    splitRows: SplitRow[]
    date: string
    categories: Category[]
  },
): LeftoverPlan {
  const { isRefund, amountCents, splitRows, date, categories } = context
  const assigned = splitTotal(splitRows)
  const leftCents =
    isRefund && amountCents && assigned > 0 ? Math.max(0, amountCents - assigned) : 0
  // A refund is split in the movement itself, so it cannot also be a part.
  const options = surplusCategories(categories, draft.categoryId ?? null).filter(
    (c) => !c.is_refund,
  )
  const id = draft.categoryId ?? defaultSurplusCategoryId(categories)
  const category = options.find((c) => c.id === id)
  const plan = { leftCents, options, category }
  if (leftCents === 0 || draft.keep) return { ...plan, result: { parts: [] } }
  if (!category) return { ...plan, result: { error: 'Elige la categoría del sobrante.' } }
  return { ...plan, result: { parts: [surplusPart(date, category.id, leftCents, draft.month)] } }
}
