import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

/** iPhone Shortcuts: personal tokens and Wallet card names (Más → Atajos de iPhone). */
export const shortcutKeys = {
  all: ['shortcuts'] as const,
  tokens: ['shortcuts', 'tokens'] as const,
  walletCards: ['shortcuts', 'wallet-cards'] as const,
  seenCards: ['shortcuts', 'seen-cards'] as const,
}

export interface ApiToken {
  id: string
  label: string
  created_at: string
  last_used_at: string | null
}

export interface WalletCard {
  id: string
  card_name: string
  account_id: string
}

/** Where the shortcuts send movements. */
export function ingestEndpoint(): string {
  return `${import.meta.env.VITE_SUPABASE_URL ?? ''}/functions/v1/ingest-event`
}

/** How card names are compared, as ingest-event does: trimmed, single spaces, lowercase. */
export function cardKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase()
}

/** Active tokens, newest first. The app never sees their hash. */
export function useApiTokens() {
  return useQuery({
    queryKey: shortcutKeys.tokens,
    queryFn: async (): Promise<ApiToken[]> => {
      const { data, error } = await supabase
        .from('api_tokens')
        .select('id, label, created_at, last_used_at')
        .is('revoked_at', null)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

/** Creates a token and returns it in clear: the only time it can be shown. */
export function useCreateApiToken() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (label: string): Promise<string> => {
      const { data, error } = await supabase.rpc('create_api_token', { p_label: label })
      if (error) throw error
      return data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: shortcutKeys.tokens }),
  })
}

/** Revoking is final: the database stamps the time and never clears it. */
export function useRevokeApiToken() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('api_tokens')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: shortcutKeys.tokens }),
  })
}

export function useWalletCards() {
  return useQuery({
    queryKey: shortcutKeys.walletCards,
    queryFn: async (): Promise<WalletCard[]> => {
      const { data, error } = await supabase
        .from('wallet_cards')
        .select('id, card_name, account_id')
        .order('card_name')
      if (error) throw error
      return data
    },
  })
}

/** Card names Wallet payments arrived with lately, newest first, without repeats. */
export function useSeenWalletCards() {
  return useQuery({
    queryKey: shortcutKeys.seenCards,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase
        .from('ingest_events')
        .select('card')
        .eq('source', 'wallet')
        .not('card', 'is', null)
        .order('received_at', { ascending: false })
        .limit(100)
      if (error) throw error
      const seen = new Map<string, string>()
      for (const row of data) {
        if (row.card && !seen.has(cardKey(row.card))) seen.set(cardKey(row.card), row.card)
      }
      return [...seen.values()]
    },
  })
}

export interface WalletCardInput {
  id?: string
  card_name: string
  account_id: string
}

export function useSaveWalletCard() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...fields }: WalletCardInput) => {
      const row = { card_name: fields.card_name.trim(), account_id: fields.account_id }
      const { error } = id
        ? await supabase.from('wallet_cards').update(row).eq('id', id)
        : await supabase.from('wallet_cards').insert(row)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: shortcutKeys.walletCards }),
  })
}

export function useDeleteWalletCard() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('wallet_cards').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: shortcutKeys.walletCards }),
  })
}
