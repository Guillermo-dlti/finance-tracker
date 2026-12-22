// Wallet: the Shortcuts "Transacción" automation, run when paying with Apple
// Pay. Always an expense. The card name maps to an account through
// wallet_cards; without a mapping (or if its account is archived) the
// movement arrives without account and is chosen in "Por revisar".

import { mexicoCityTime } from '../../_shared/notifications/schedule.ts'
import type { IngestEvent } from '../payload.ts'
import type { AccountRef, IngestDraft, WalletCardRef } from './types.ts'

const DEFAULT_DESCRIPTION = 'Pago con Wallet'

/** How a card name is compared: trimmed, single spaces, lowercase. */
export function cardKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase()
}

/** The account a Wallet card maps to, or null. */
export function walletAccount(
  card: string | null,
  cards: WalletCardRef[],
  accounts: AccountRef[],
): string | null {
  if (!card) return null
  const key = cardKey(card)
  const mapping = cards.find((c) => cardKey(c.card_name) === key)
  if (!mapping) return null
  const account = accounts.find((a) => a.id === mapping.account_id)
  return account && !account.archived ? account.id : null
}

export function walletDraft(
  event: IngestEvent,
  cards: WalletCardRef[],
  accounts: AccountRef[],
  receivedAt: Date,
): IngestDraft {
  const instant = event.occurredAt ? new Date(event.occurredAt) : receivedAt
  return {
    type: 'expense',
    amount_cents: event.amountCents,
    occurred_on: mexicoCityTime(instant).date,
    account_id: walletAccount(event.card, cards, accounts),
    to_account_id: null,
    description: event.merchant ?? DEFAULT_DESCRIPTION,
    merchant: event.merchant,
    concept: null,
  }
}
