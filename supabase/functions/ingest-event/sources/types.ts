// What every source turns an event into, and what it gets to do it.

export interface AccountRef {
  id: string
  archived: boolean
}

export interface WalletCardRef {
  card_name: string
  account_id: string
}

/** A movement to save through ingest_transaction (account may be unknown). */
export interface IngestDraft {
  type: 'expense' | 'income'
  amount_cents: number | null
  /** "YYYY-MM-DD" in Mexico City. */
  occurred_on: string
  account_id: string | null
  to_account_id: null
  description: string
  merchant: string | null
  concept: string | null
}

export interface SourceContext {
  cards: WalletCardRef[]
  accounts: AccountRef[]
  receivedAt: Date
}

/** A draft, or why the event cannot become one (kept in ingest_events). */
export type SourceResult = { draft: IngestDraft } | { unsupported: string } | { error: string }
