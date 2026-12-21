import { describe, expect, it } from 'vitest'
import {
  accountKindEmpty,
  accountKindHeading,
  accountKindOptions,
  accountKindTotal,
  filterByAccountKind,
  movementsKindParam,
} from './accountKind'

// Made-up movements of account "acc-1" (a debit or a credit card).
const REFUND = 'cat-refund'
const refunds = new Set([REFUND])
const row = (
  id: string,
  type: 'expense' | 'income' | 'transfer',
  amount_cents: number,
  extra: { category_id?: string; to_account_id?: string } = {},
) => ({ id, type, amount_cents, category_id: extra.category_id ?? null, to_account_id: extra.to_account_id ?? null })

const rows = [
  row('e1', 'expense', 120_000),
  row('e2', 'expense', 311_220),
  row('i1', 'income', 500_000, { category_id: 'cat-salary' }),
  row('r1', 'income', 40_000, { category_id: REFUND }),
  row('tIn', 'transfer', 250_000, { to_account_id: 'acc-1' }),
  row('tOut', 'transfer', 90_000, { to_account_id: 'acc-2' }),
]
const ids = (list: { id: string }[]) => list.map((t) => t.id)

describe('filterByAccountKind on a debit account', () => {
  it('Todos keeps everything', () => {
    expect(ids(filterByAccountKind(rows, 'all', 'acc-1', false, refunds))).toEqual(ids(rows))
  })

  it('Gastos is only expenses', () => {
    expect(ids(filterByAccountKind(rows, 'expense', 'acc-1', false, refunds))).toEqual(['e1', 'e2'])
  })

  it('Ingresos leaves out refunds and transfers, like Movimientos', () => {
    expect(ids(filterByAccountKind(rows, 'income', 'acc-1', false, refunds))).toEqual(['i1'])
  })

  it('counts every income when there are no refund categories', () => {
    expect(ids(filterByAccountKind(rows, 'income', 'acc-1', false, new Set()))).toEqual(['i1', 'r1'])
  })
})

describe('filterByAccountKind on a credit card', () => {
  it('Pagos has the payments to the card and every income, refunds included', () => {
    expect(ids(filterByAccountKind(rows, 'income', 'acc-1', true, refunds))).toEqual(['i1', 'r1', 'tIn'])
  })

  it('a transfer out of the card is only in Todos', () => {
    expect(ids(filterByAccountKind(rows, 'income', 'acc-1', true, refunds))).not.toContain('tOut')
    expect(ids(filterByAccountKind(rows, 'expense', 'acc-1', true, refunds))).not.toContain('tOut')
  })
})

describe('accountKindTotal', () => {
  it('sums the expenses shown', () => {
    const shown = filterByAccountKind(rows, 'expense', 'acc-1', false, refunds)
    expect(accountKindTotal(shown, 'expense')).toBe(431_220)
  })

  it('sums the payments of a card, refunds included', () => {
    const shown = filterByAccountKind(rows, 'income', 'acc-1', true, refunds)
    expect(accountKindTotal(shown, 'income')).toBe(790_000)
  })

  it('is zero when nothing matches, and null for Todos', () => {
    expect(accountKindTotal([], 'expense')).toBe(0)
    expect(accountKindTotal(rows, 'all')).toBeNull()
  })
})

describe('texts', () => {
  it('names the third option by account type', () => {
    expect(accountKindOptions(false).map((o) => o.label)).toEqual(['Todos', 'Gastos', 'Ingresos'])
    expect(accountKindOptions(true).map((o) => o.label)).toEqual(['Todos', 'Gastos', 'Pagos'])
  })

  it('writes the total line and the empty state', () => {
    expect(accountKindHeading('expense', false, 'diciembre')).toBe('Gastos en diciembre')
    expect(accountKindHeading('income', true, 'diciembre')).toBe('Pagos en diciembre')
    expect(accountKindEmpty('expense', false, 'diciembre')).toBe('Sin gastos en diciembre')
    expect(accountKindEmpty('income', false, 'diciembre')).toBe('Sin ingresos en diciembre')
    expect(accountKindEmpty('income', true, 'diciembre')).toBe('Sin pagos en diciembre')
  })

  it('maps the option to the "tipo" of Movimientos', () => {
    expect(movementsKindParam('all', false)).toBe('')
    expect(movementsKindParam('expense', true)).toBe('gastos')
    expect(movementsKindParam('income', false)).toBe('ingresos')
    expect(movementsKindParam('income', true)).toBe('transferencias')
  })
})
