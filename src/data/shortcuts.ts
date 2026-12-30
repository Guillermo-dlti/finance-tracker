import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cardKey } from '../../supabase/functions/_shared/walletCard.ts'
import { supabase } from '../lib/supabase'

export { cardKey, findWalletCard } from '../../supabase/functions/_shared/walletCard.ts'

/** iPhone Shortcuts: personal tokens and Wallet card names (Más → Atajos de iPhone). */
export const shortcutKeys = {
  all: ['shortcuts'] as const,
  tokens: ['shortcuts', 'tokens'] as const,
  walletCards: ['shortcuts', 'wallet-cards'] as const,
  seenCards: ['shortcuts', 'seen-cards'] as const,
  reviewCards: ['shortcuts', 'review-cards'] as const,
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

/** The Wallet card each of these movements was paid with, by movement id. */
export function useWalletCardNames(transactionIds: string[]) {
  return useQuery({
    queryKey: [...shortcutKeys.reviewCards, transactionIds],
    enabled: transactionIds.length > 0,
    // Keeps the names on screen while the list of ids changes.
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<Map<string, string>> => {
      const { data, error } = await supabase
        .from('ingest_events')
        .select('transaction_id, card')
        .eq('source', 'wallet')
        .in('transaction_id', transactionIds)
        .not('card', 'is', null)
      if (error) throw error
      return new Map(data.map((row) => [row.transaction_id!, row.card!]))
    },
  })
}

/** What a review card asks to remember: this Wallet card pays from this account. */
export interface RememberCard {
  card_name: string
  account_id: string
  /** The mapping it replaces, only when the user chose to change it. */
  replace?: { id: string; account_id: string }
}

/** A mapping just saved, with what it takes to undo it. */
export interface LearnedCard {
  id: string
  /** The account it had before; null when the mapping is new. */
  previousAccountId: string | null
}

/**
 * Saves the mapping. Never overwrites one without `replace`: if the card got
 * one meanwhile, it stays and nothing is learned (null).
 */
export async function rememberWalletCard(card: RememberCard): Promise<LearnedCard | null> {
  if (card.replace) {
    const { data, error } = await supabase
      .from('wallet_cards')
      .update({ account_id: card.account_id })
      .eq('id', card.replace.id)
      .eq('account_id', card.replace.account_id)
      .select('id')
    if (error) throw error
    return data[0] ? { id: data[0].id, previousAccountId: card.replace.account_id } : null
  }
  const { data, error } = await supabase
    .from('wallet_cards')
    .insert({ card_name: card.card_name.trim(), account_id: card.account_id })
    .select('id')
    .single()
  if (error?.code === '23505') return null
  if (error) throw error
  return { id: data.id, previousAccountId: null }
}

/** "Deshacer" after confirming: the mappings go back to how they were. */
export function useForgetLearnedCards() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (cards: LearnedCard[]) => {
      for (const { id, previousAccountId } of cards) {
        const { error } = previousAccountId
          ? await supabase.from('wallet_cards').update({ account_id: previousAccountId }).eq('id', id)
          : await supabase.from('wallet_cards').delete().eq('id', id)
        if (error) throw error
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: shortcutKeys.walletCards }),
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
