import type { Transaction } from '../../lib/types'

/** Groups transactions (already sorted newest first) by occurred_on. */
export function groupByDay(transactions: Transaction[]): [string, Transaction[]][] {
  const groups = new Map<string, Transaction[]>()
  for (const t of transactions) {
    const list = groups.get(t.occurred_on)
    if (list) list.push(t)
    else groups.set(t.occurred_on, [t])
  }
  return [...groups.entries()]
}
