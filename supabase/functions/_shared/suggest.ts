// Category suggestion for a movement that arrives by itself (email, Wallet):
// the category of an earlier confirmed movement from the same merchant.
// Runs with the service_role key, so every query filters by user_id.

import type { SupabaseClient } from '@supabase/supabase-js'
import { firstSuggestSource, SUGGEST_LOOKBACK } from './suggestSource.ts'

export interface RefundSplit {
  category_id: string
  amount_cents: number
}

export interface Suggestion {
  categoryId: string | null
  refundSplits: RefundSplit[]
}

/** What the suggestion looks at. */
export interface SuggestDraft {
  type: 'expense' | 'income' | 'transfer'
  amount_cents: number | null
  description: string
  merchant: string | null
  concept: string | null
}

/** Escapes LIKE wildcards so ilike works as a case-insensitive equality. */
export function likeExact(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`)
}

/**
 * Category (and, for refunds, how it was split) of the last confirmed
 * transaction from the same merchant and payment concept; then from the same
 * merchant; then a manual transaction whose description is the merchant
 * name. For SPEI the merchant is the sender, so the concept tells apart
 * different deposits from the same account. Transactions that paid someone's
 * debt are skipped: the app suggests linking those. The budget month is left
 * automatic.
 */
export async function suggestCategory(
  db: SupabaseClient,
  userId: string,
  draft: SuggestDraft,
): Promise<Suggestion> {
  const none: Suggestion = { categoryId: null, refundSplits: [] }
  if (draft.type === 'transfer' || !draft.merchant) return none
  const merchant = draft.merchant

  const base = () =>
    db
      .from('transactions')
      .select('category_id, amount_cents, refund_splits, debt_payments(id)')
      .eq('user_id', userId)
      .eq('status', 'confirmed')
      .eq('type', draft.type)
      .not('category_id', 'is', null)
      .order('occurred_on', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(SUGGEST_LOOKBACK)

  const attempts = [
    draft.concept
      ? () =>
          base()
            .ilike('merchant', likeExact(merchant))
            .ilike('concept', likeExact(draft.concept!))
      : null,
    () => base().ilike('merchant', likeExact(merchant)),
    () => base().eq('source', 'manual').ilike('description', likeExact(draft.description)),
  ]

  for (const attempt of attempts) {
    if (!attempt) continue
    const { data, error } = await attempt()
    if (error) throw error
    const row = firstSuggestSource(data)
    if (row) {
      return {
        categoryId: row.category_id,
        refundSplits: await suggestSplits(
          db,
          userId,
          row.category_id,
          row.amount_cents,
          row.refund_splits as unknown as RefundSplit[],
          draft.amount_cents,
        ),
      }
    }
  }
  return none
}

/**
 * The split of the previous refund, while its category is still a refund:
 * the same split when the amount is the same (a recurring refund); the whole
 * new amount when it went to a single category; otherwise none. Archived
 * categories are dropped.
 */
async function suggestSplits(
  db: SupabaseClient,
  userId: string,
  categoryId: string | null,
  previousAmount: number | null,
  previousSplits: RefundSplit[],
  amount: number | null,
): Promise<RefundSplit[]> {
  if (!categoryId || amount === null || previousSplits.length === 0) return []
  const ids = [categoryId, ...previousSplits.map((s) => s.category_id)]
  const { data, error } = await db
    .from('categories')
    .select('id, is_refund, archived')
    .eq('user_id', userId)
    .in('id', ids)
  if (error) throw error
  const byId = new Map(data.map((c) => [c.id, c]))
  if (!byId.get(categoryId)?.is_refund) return []
  if (previousSplits.some((s) => !byId.get(s.category_id) || byId.get(s.category_id)!.archived)) {
    return []
  }
  if (previousAmount === amount) return previousSplits
  if (previousSplits.length === 1) {
    return [{ category_id: previousSplits[0].category_id, amount_cents: amount }]
  }
  return []
}
