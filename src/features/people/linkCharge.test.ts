import { describe, expect, it } from 'vitest'
import type { Transaction } from '../../lib/types'
import { linkableExpenses, searchKey, type ExpenseShare } from './linkCharge'

// Made-up movements and people only.
const tx = (id: string, extra: Partial<Transaction> = {}) =>
  ({
    id,
    type: 'expense',
    status: 'confirmed',
    amount_cents: 10000,
    description: `Cargo ${id}`,
    merchant: null,
    ...extra,
  }) as Transaction

const PERSON = 'persona-a'
const OTHER = 'persona-b'

const ids = (list: Transaction[]) => list.map((t) => t.id)

function run(
  transactions: Transaction[],
  shares: ExpenseShare[] = [],
  paid: string[] = [],
  search = '',
) {
  return ids(
    linkableExpenses({
      transactions,
      shares,
      paidTransactionIds: new Set(paid),
      personId: PERSON,
      search,
    }),
  )
}

describe('linkableExpenses', () => {
  it('keeps confirmed expenses, in the given order', () => {
    expect(run([tx('b'), tx('a')])).toEqual(['b', 'a'])
  })

  it('leaves out incomes, transfers and movements that are not confirmed', () => {
    expect(
      run([
        tx('gasto'),
        tx('ingreso', { type: 'income' }),
        tx('transferencia', { type: 'transfer' }),
        tx('pendiente', { status: 'pending_review' }),
        tx('descartado', { status: 'discarded' }),
      ]),
    ).toEqual(['gasto'])
  })

  it('leaves out expenses already shared with this person', () => {
    const shares = [{ transaction_id: 'ligado', person_id: PERSON, amount_cents: 2000 }]
    expect(run([tx('ligado'), tx('libre')], shares)).toEqual(['libre'])
  })

  it('keeps expenses shared with someone else while something is left', () => {
    const shares = [
      { transaction_id: 'parte', person_id: OTHER, amount_cents: 5000 },
      { transaction_id: 'completo', person_id: OTHER, amount_cents: 10000 },
    ]
    expect(run([tx('parte'), tx('completo')], shares)).toEqual(['parte'])
  })

  it('adds up every share of an expense', () => {
    const shares = [
      { transaction_id: 'x', person_id: OTHER, amount_cents: 6000 },
      { transaction_id: 'x', person_id: 'persona-c', amount_cents: 4000 },
      { transaction_id: null, person_id: PERSON, amount_cents: 999 },
    ]
    expect(run([tx('x'), tx('y')], shares)).toEqual(['y'])
  })

  it('leaves out debt payments, whose payment the share would replace', () => {
    expect(run([tx('pago'), tx('gasto')], [], ['pago'])).toEqual(['gasto'])
  })

  it('searches the description and the merchant, without case or accents', () => {
    const list = [
      tx('cafe', { description: 'Café de la esquina' }),
      tx('tienda', { description: null, merchant: 'TIENDA DEMO' }),
      tx('otro', { description: 'Gasolina' }),
    ]
    expect(run(list, [], [], 'CAFE')).toEqual(['cafe'])
    expect(run(list, [], [], ' tienda ')).toEqual(['tienda'])
    expect(run(list, [], [], '')).toEqual(['cafe', 'tienda', 'otro'])
    expect(run(list, [], [], 'nada')).toEqual([])
  })
})

describe('searchKey', () => {
  it('drops accents and case', () => {
    expect(searchKey('  Pañuelos ÁRBOL ')).toBe('panuelos arbol')
  })
})
