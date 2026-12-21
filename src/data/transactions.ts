import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { monthRange } from '../lib/dates'
import { supabase } from '../lib/supabase'
import type { Transaction, TransactionInput } from '../lib/types'
import { accountKeys } from './accounts'

/** Movimientos filter by kind: incomes and refunds are told apart by category. */
export type TransactionKind = 'expense' | 'income' | 'refund' | 'transfer'

export interface TransactionFilters {
  month: string
  /** Either side of a transfer counts. Empty or missing: every account. */
  accountIds?: readonly string[]
  /** Empty or missing: every category. */
  categoryIds?: readonly string[]
  kind?: TransactionKind
  /** Income categories marked as refund; needed by the income / refund kinds. */
  refundCategoryIds?: string[]
}

export const transactionKeys = {
  all: ['transactions'] as const,
  list: (filters: TransactionFilters) => ['transactions', 'list', filters] as const,
  recent: (limit: number, accountId: string | null = null) =>
    ['transactions', 'recent', limit, accountId] as const,
  range: (accountIds: string[], from: string) =>
    ['transactions', 'range', accountIds, from] as const,
  lastAccount: ['transactions', 'last-account'] as const,
  recentCategories: (limit: number) => ['transactions', 'recent-categories', limit] as const,
}

export const LAST_ACCOUNT_KEY = 'lastAccountId'

/** Confirmed transactions of a month, newest first, optionally filtered. */
export function useTransactions(filters: TransactionFilters) {
  return useQuery({
    queryKey: transactionKeys.list(filters),
    queryFn: async (): Promise<Transaction[]> => {
      const { start, end } = monthRange(filters.month)
      let query = supabase
        .from('transactions')
        .select('*')
        .eq('status', 'confirmed')
        .gte('occurred_on', start)
        .lte('occurred_on', end)
        .order('occurred_on', { ascending: false })
        .order('created_at', { ascending: false })
      const accountIds = filters.accountIds ?? []
      if (accountIds.length > 0) {
        const list = `(${accountIds.join(',')})`
        query = query.or(`account_id.in.${list},to_account_id.in.${list}`)
      }
      const categoryIds = filters.categoryIds ?? []
      if (categoryIds.length > 0) query = query.in('category_id', categoryIds)
      const refundIds = filters.refundCategoryIds ?? []
      switch (filters.kind) {
        case 'expense':
        case 'transfer':
          query = query.eq('type', filters.kind)
          break
        case 'income':
          query = query.eq('type', 'income')
          if (refundIds.length > 0) query = query.not('category_id', 'in', `(${refundIds.join(',')})`)
          break
        case 'refund':
          if (refundIds.length === 0) return []
          query = query.eq('type', 'income').in('category_id', refundIds)
          break
      }
      const { data, error } = await query
      if (error) throw error
      return data as Transaction[]
    },
  })
}

export function useRecentTransactions(limit = 5, accountId: string | null = null, enabled = true) {
  return useQuery({
    ...recentTransactionsQuery(limit, accountId),
    enabled,
    // Switching account keeps the previous list until the new one arrives (Home cards).
    placeholderData: keepPreviousData,
  })
}

/** Newest confirmed transactions, all or of one account (either side of a transfer). */
export function recentTransactionsQuery(limit: number, accountId: string | null = null) {
  return queryOptions({
    queryKey: transactionKeys.recent(limit, accountId),
    queryFn: async (): Promise<Transaction[]> => {
      let query = supabase
        .from('transactions')
        .select('*')
        .eq('status', 'confirmed')
        .order('occurred_on', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(limit)
      if (accountId) query = query.or(`account_id.eq.${accountId},to_account_id.eq.${accountId}`)
      const { data, error } = await query
      if (error) throw error
      return data as Transaction[]
    },
  })
}

/** Confirmed expenses / incomes of the given accounts since a date (credit periods). */
export function useAccountTransactionsSince(accountIds: string[], from: string) {
  return useQuery({
    queryKey: transactionKeys.range(accountIds, from),
    enabled: accountIds.length > 0,
    queryFn: async (): Promise<Transaction[]> => {
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .eq('status', 'confirmed')
        .in('type', ['expense', 'income'])
        .in('account_id', accountIds)
        .gte('occurred_on', from)
      if (error) throw error
      return data as Transaction[]
    },
  })
}

/** Categories of the latest confirmed transactions, to rank the quick entry chips. */
export function useRecentCategoryIds(limit = 100) {
  return useQuery({
    queryKey: transactionKeys.recentCategories(limit),
    queryFn: async (): Promise<(string | null)[]> => {
      const { data, error } = await supabase
        .from('transactions')
        .select('category_id')
        .eq('status', 'confirmed')
        .not('category_id', 'is', null)
        .order('occurred_on', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(limit)
      if (error) throw error
      return data.map((row) => row.category_id)
    },
  })
}

/** Account of the most recent manual entry; falls back to the last one used on this device. */
export function useLastUsedAccountId() {
  return useQuery({
    queryKey: transactionKeys.lastAccount,
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await supabase
        .from('transactions')
        .select('account_id')
        .eq('source', 'manual')
        .order('created_at', { ascending: false })
        .limit(1)
      if (error) throw error
      return data[0]?.account_id ?? localStorage.getItem(LAST_ACCOUNT_KEY)
    },
  })
}

function invalidateTransactionData(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: transactionKeys.all })
  queryClient.invalidateQueries({ queryKey: accountKeys.balances })
}

export function useSaveTransaction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: TransactionInput }) => {
      const query = id
        ? supabase.from('transactions').update(input).eq('id', id)
        : supabase.from('transactions').insert({ ...input, source: 'manual' })
      const { error } = await query
      if (error) throw error
      if (!id) localStorage.setItem(LAST_ACCOUNT_KEY, input.account_id)
    },
    onSuccess: () => invalidateTransactionData(queryClient),
  })
}

export function useDeleteTransaction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('transactions').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => invalidateTransactionData(queryClient),
  })
}
