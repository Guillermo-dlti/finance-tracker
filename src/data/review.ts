import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { EmailImport, IncomePart, RefundSplit, ReviewTransaction, Transaction } from '../lib/types'
import { accountKeys } from './accounts'
import { rememberWalletCard, shortcutKeys, type LearnedCard, type RememberCard } from './shortcuts'
import { transactionKeys } from './transactions'

export const reviewKeys = {
  all: ['review'] as const,
  pending: ['review', 'pending'] as const,
  errors: ['review', 'errors'] as const,
  count: ['review', 'count'] as const,
  ignored: ['review', 'ignored'] as const,
}

export interface PendingReview {
  items: ReviewTransaction[]
  /** Manual transactions that imported ones may duplicate, by id. */
  duplicates: Map<string, Transaction>
}

/** Imported transactions waiting for review, newest first. */
export function usePendingReview() {
  return useQuery({
    queryKey: reviewKeys.pending,
    queryFn: async (): Promise<PendingReview> => {
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .eq('status', 'pending_review')
        .order('occurred_on', { ascending: false })
        .order('created_at', { ascending: false })
      if (error) throw error
      const items = data as ReviewTransaction[]

      const ids = [
        ...new Set(items.map((t) => t.possible_duplicate_of).filter((id): id is string => !!id)),
      ]
      const duplicates = new Map<string, Transaction>()
      if (ids.length > 0) {
        const res = await supabase.from('transactions').select('*').in('id', ids)
        if (res.error) throw res.error
        for (const t of res.data as Transaction[]) duplicates.set(t.id, t)
      }
      return { items, duplicates }
    },
  })
}

export type ImportError = Pick<
  EmailImport,
  'id' | 'message_id' | 'received_at' | 'subject' | 'status' | 'error' | 'body' | 'created_at'
>

/** Emails the importer could not turn into a transaction, not yet dismissed. */
export function useImportErrors() {
  return useQuery({
    queryKey: reviewKeys.errors,
    queryFn: async (): Promise<ImportError[]> => {
      const { data, error } = await supabase
        .from('email_imports')
        .select('id, message_id, received_at, subject, status, error, body, created_at')
        .in('status', ['unrecognized', 'no_account'])
        .eq('resolved', false)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data as ImportError[]
    },
  })
}

export type IgnoredEmail = Pick<EmailImport, 'id' | 'received_at' | 'subject' | 'created_at'>

/** Latest Santander emails logged as ignored (not transactions), to check them. */
export function useIgnoredEmails(limit = 50) {
  return useQuery({
    queryKey: reviewKeys.ignored,
    queryFn: async (): Promise<IgnoredEmail[]> => {
      const { data, error } = await supabase
        .from('email_imports')
        .select('id, received_at, subject, created_at')
        .eq('status', 'ignored')
        .order('created_at', { ascending: false })
        .limit(limit)
      if (error) throw error
      return data
    },
  })
}

/** Imported transactions waiting for review. */
export function usePendingReviewCount() {
  return useQuery({
    queryKey: [...reviewKeys.count, 'pending'],
    queryFn: async (): Promise<number> => {
      const { count, error } = await supabase
        .from('transactions')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending_review')
      if (error) throw error
      return count ?? 0
    },
  })
}

/** Emails the importer could not read, not yet dismissed. */
export function useImportErrorCount() {
  return useQuery({
    queryKey: [...reviewKeys.count, 'errors'],
    queryFn: async (): Promise<number> => {
      const { count, error } = await supabase
        .from('email_imports')
        .select('id', { count: 'exact', head: true })
        .in('status', ['unrecognized', 'no_account'])
        .eq('resolved', false)
      if (error) throw error
      return count ?? 0
    },
  })
}

function useInvalidateReview() {
  const queryClient = useQueryClient()
  return () => {
    queryClient.invalidateQueries({ queryKey: reviewKeys.all })
    queryClient.invalidateQueries({ queryKey: transactionKeys.all })
    queryClient.invalidateQueries({ queryKey: accountKeys.balances })
  }
}

export interface ConfirmReviewInput {
  id: string
  amount_cents: number
  category_id: string | null
  budget_month: string | null
  refund_splits: RefundSplit[]
  /** What is left of a refund, sent to an income category. */
  income_parts?: IncomePart[]
  /** Only for a movement that arrived without account (Wallet without mapping). */
  account_id?: string
  /** Then map its Wallet card to that account, so the next ones arrive with it. */
  remember_card?: RememberCard
}

export interface ConfirmReviewResult {
  learned?: LearnedCard
  /** The movement was confirmed, but its card could not be remembered. */
  cardNotSaved?: boolean
}

export function useConfirmReview() {
  const invalidate = useInvalidateReview()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      remember_card,
      ...fields
    }: ConfirmReviewInput): Promise<ConfirmReviewResult> => {
      const { error } = await supabase
        .from('transactions')
        .update({ status: 'confirmed', ...fields })
        .eq('id', id)
        .eq('status', 'pending_review')
      if (error) throw error
      if (!remember_card) return {}
      // The movement is confirmed already: a failure here must not say otherwise.
      try {
        return { learned: (await rememberWalletCard(remember_card)) ?? undefined }
      } catch {
        return { cardNotSaved: true }
      }
    },
    onSuccess: (_result, input) => {
      invalidate()
      if (input.remember_card) {
        queryClient.invalidateQueries({ queryKey: shortcutKeys.walletCards })
      }
    },
  })
}

export function useDiscardReview() {
  const invalidate = useInvalidateReview()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('transactions')
        .update({ status: 'discarded' })
        .eq('id', id)
        .eq('status', 'pending_review')
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

/** "Deshacer" after confirming or discarding: back to review as they arrived. */
export function useRestoreReviews() {
  const invalidate = useInvalidateReview()
  return useMutation({
    mutationFn: async (items: ReviewTransaction[]) => {
      const results = await Promise.all(
        items.map((t) =>
          supabase
            .from('transactions')
            .update({
              status: 'pending_review',
              amount_cents: t.amount_cents,
              category_id: t.category_id,
              budget_month: t.budget_month,
              refund_splits: t.refund_splits,
              income_parts: t.income_parts ?? [],
              account_id: t.account_id,
            })
            .eq('id', t.id)
            .in('status', ['confirmed', 'discarded']),
        ),
      )
      const failed = results.find((r) => r.error)
      if (failed?.error) throw failed.error
    },
    // Also when only some came back.
    onSettled: invalidate,
  })
}

export function useResolveImportError() {
  const invalidate = useInvalidateReview()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('email_imports').update({ resolved: true }).eq('id', id)
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

/** Removes email log rows for good (ignored and unrecognized emails). */
export function useDeleteEmailImports() {
  const invalidate = useInvalidateReview()
  return useMutation({
    mutationFn: async (ids: string[]) => {
      if (ids.length === 0) return
      const { error } = await supabase.from('email_imports').delete().in('id', ids)
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}
