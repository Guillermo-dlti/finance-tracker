// "Ligar un cargo" on a person: which of my expenses can take a share owed
// by that person. Pure, tested apart; saving goes through the quick entry
// form, the same as "¿Alguien te debe parte?".

import type { Transaction } from '../../lib/types'

/** A share of an expense owed by someone (a debt with transaction_id). */
export interface ExpenseShare {
  transaction_id: string | null
  person_id: string
  amount_cents: number
}

/** Lowercase without accents, so "cafe" finds "Café". */
export function searchKey(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
}

/**
 * Confirmed expenses that `personId` could owe part of, newest first as
 * given. Left out: incomes and transfers; expenses already shared with this
 * person; expenses others already owe in full (nothing left to share); and
 * debt payments ("Le pagaste"), because a share would replace the payment
 * when the form saves. `search` matches the description or the merchant.
 */
export function linkableExpenses({
  transactions,
  shares,
  paidTransactionIds,
  personId,
  search = '',
}: {
  transactions: Transaction[]
  shares: ExpenseShare[]
  /** Movements that pay a debt. */
  paidTransactionIds: ReadonlySet<string>
  personId: string
  search?: string
}): Transaction[] {
  const owed = new Map<string, number>()
  const withPerson = new Set<string>()
  for (const s of shares) {
    if (!s.transaction_id) continue
    owed.set(s.transaction_id, (owed.get(s.transaction_id) ?? 0) + s.amount_cents)
    if (s.person_id === personId) withPerson.add(s.transaction_id)
  }
  const query = searchKey(search)
  return transactions.filter(
    (t) =>
      t.type === 'expense' &&
      t.status === 'confirmed' &&
      !paidTransactionIds.has(t.id) &&
      !withPerson.has(t.id) &&
      (owed.get(t.id) ?? 0) < t.amount_cents &&
      (!query ||
        searchKey(t.description ?? '').includes(query) ||
        searchKey(t.merchant ?? '').includes(query)),
  )
}
