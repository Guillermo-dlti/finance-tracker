import type { Transaction } from '../../lib/types'

/** The type filter in an account's detail. */
export type AccountKind = 'all' | 'expense' | 'income'

type Row = Pick<Transaction, 'type' | 'amount_cents' | 'category_id' | 'to_account_id'>

/** The options of the control; on a credit card the third one is "Pagos". */
export function accountKindOptions(isCredit: boolean) {
  return [
    { value: 'all', label: 'Todos' },
    { value: 'expense', label: 'Gastos' },
    { value: 'income', label: isCredit ? 'Pagos' : 'Ingresos' },
  ] as const satisfies readonly { value: AccountKind; label: string }[]
}

/**
 * Whether a movement of the account belongs to the chosen option. Same
 * definitions as the type filter of Movimientos:
 * - Gastos: expenses.
 * - Ingresos: incomes that are not refunds (every income when there are no
 *   refund categories). Refunds and transfers are only in "Todos".
 * - Pagos (credit cards): payments to the card (transfers into it) and every
 *   income on it, refunds and credits included.
 * A transfer out of the account is only in "Todos".
 */
export function matchesAccountKind(
  t: Row,
  kind: AccountKind,
  accountId: string,
  isCredit: boolean,
  refundCategoryIds: ReadonlySet<string>,
): boolean {
  switch (kind) {
    case 'all':
      return true
    case 'expense':
      return t.type === 'expense'
    case 'income':
      if (isCredit) return t.type === 'income' || (t.type === 'transfer' && t.to_account_id === accountId)
      return t.type === 'income' && !(t.category_id && refundCategoryIds.has(t.category_id))
  }
}

/** The movements of an account that fit the option. */
export function filterByAccountKind<T extends Row>(
  transactions: readonly T[],
  kind: AccountKind,
  accountId: string,
  isCredit: boolean,
  refundCategoryIds: ReadonlySet<string>,
): T[] {
  return transactions.filter((t) => matchesAccountKind(t, kind, accountId, isCredit, refundCategoryIds))
}

/** Sum of the movements shown, or null for "Todos" (no single total makes sense there). */
export function accountKindTotal(
  shown: readonly Pick<Transaction, 'amount_cents'>[],
  kind: AccountKind,
): number | null {
  if (kind === 'all') return null
  return shown.reduce((sum, t) => sum + t.amount_cents, 0)
}

/** "Gastos en diciembre" / "Ingresos en diciembre" / "Pagos en diciembre". */
export function accountKindHeading(kind: Exclude<AccountKind, 'all'>, isCredit: boolean, month: string) {
  const label = accountKindOptions(isCredit).find((o) => o.value === kind)!.label
  return `${label} en ${month}`
}

/** "Sin gastos en diciembre" / "Sin ingresos…" / "Sin pagos…". */
export function accountKindEmpty(kind: Exclude<AccountKind, 'all'>, isCredit: boolean, month: string) {
  const noun = kind === 'expense' ? 'gastos' : isCredit ? 'pagos' : 'ingresos'
  return `Sin ${noun} en ${month}`
}

/** `tipo` of Movimientos for "Ver todos" (a credit card's Pagos are transfers into it). */
export function movementsKindParam(kind: AccountKind, isCredit: boolean): string {
  if (kind === 'expense') return 'gastos'
  if (kind === 'income') return isCredit ? 'transferencias' : 'ingresos'
  return ''
}
