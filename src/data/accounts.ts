import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { Account, AccountInput } from '../lib/types'

export const accountKeys = {
  all: ['accounts'] as const,
  balances: ['account_balances'] as const,
}

export function useAccounts() {
  return useQuery({
    queryKey: accountKeys.all,
    queryFn: async (): Promise<Account[]> => {
      const { data, error } = await supabase
        .from('accounts')
        .select('*')
        .order('archived')
        .order('created_at')
      if (error) throw error
      return data as Account[]
    },
  })
}

/** Current balance per account id (for credit accounts: amount owed). */
export function useAccountBalances() {
  return useQuery({
    queryKey: accountKeys.balances,
    queryFn: async (): Promise<Map<string, number>> => {
      const { data, error } = await supabase
        .from('account_balances')
        .select('account_id, balance_cents')
      if (error) throw error
      const map = new Map<string, number>()
      for (const row of data) {
        if (row.account_id) map.set(row.account_id, row.balance_cents ?? 0)
      }
      return map
    },
  })
}

export function useSaveAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: AccountInput }) => {
      const payload = {
        ...input,
        name: input.name.trim(),
        statement_day: input.type === 'credit' ? input.statement_day : null,
      }
      const query = id
        ? supabase.from('accounts').update(payload).eq('id', id)
        : supabase.from('accounts').insert(payload)
      const { error } = await query
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: accountKeys.all })
      queryClient.invalidateQueries({ queryKey: accountKeys.balances })
    },
  })
}

export function useSetAccountArchived() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) => {
      const { error } = await supabase.from('accounts').update({ archived }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: accountKeys.all })
    },
  })
}
