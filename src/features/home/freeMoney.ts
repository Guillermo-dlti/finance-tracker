// "Dinero libre": what you really have once what is already committed is
// taken off. Amounts are integer cents.
//
//   free = balances of non-credit accounts
//        − what is owed on credit cards (a card with money in favor adds)
//        − what you owe to people (pending, net of partial payments)
//
// What people owe you is left out: it is not money until they pay.

import { formatCents } from '../../lib/money'
import type { Account } from '../../lib/types'

type AccountLike = Pick<Account, 'id' | 'name' | 'type' | 'archived'>

export interface FreeMoneyLine {
  accountId: string
  name: string
  /** What this line adds (+) or takes off (−) of the total. */
  cents: number
}

export interface FreeMoney {
  /** Debit, cash and the like: their balance. */
  assets: FreeMoneyLine[]
  /** Credit cards: minus what is owed (plus when a card has money in favor). */
  cards: FreeMoneyLine[]
  /** Minus what you owe to people. */
  owedToPeopleCents: number
  totalCents: number
}

export function freeMoney(
  accounts: AccountLike[],
  /** Balance per account; for credit, what is owed (negative: in favor). */
  balances: Map<string, number>,
  /** Sum of "Le debes" pending, as in Personas. */
  owedToPeopleCents: number,
): FreeMoney {
  const assets: FreeMoneyLine[] = []
  const cards: FreeMoneyLine[] = []
  for (const account of accounts) {
    if (account.archived) continue
    const balance = balances.get(account.id) ?? 0
    if (account.type === 'credit') {
      cards.push({ accountId: account.id, name: account.name, cents: -balance })
    } else {
      assets.push({ accountId: account.id, name: account.name, cents: balance })
    }
  }
  const sum = (lines: FreeMoneyLine[]) => lines.reduce((total, l) => total + l.cents, 0)
  return {
    assets,
    cards,
    owedToPeopleCents,
    totalCents: sum(assets) + sum(cards) - owedToPeopleCents,
  }
}

/** "$1,000.00", or "−$1,000.00" when negative; with `plus`, "+" on positives. */
export function signedCents(cents: number, plus = false): string {
  if (cents < 0) return `−${formatCents(-cents)}`
  return `${plus && cents > 0 ? '+' : ''}${formatCents(cents)}`
}
