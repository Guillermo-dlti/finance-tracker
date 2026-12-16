import { describe, expect, it } from 'vitest'
import type { Category, DebtBalance, DebtPayment } from '../../lib/types'
import {
  candidateDebts,
  paymentChoiceFromDb,
  paymentPlan,
  paymentsToDb,
  resolvePrefill,
  shareRowsFromDb,
  sharesSum,
  sharesToDb,
  type ShareRow,
} from './debtEntry'

const debt = (id: string, fields: Partial<DebtBalance> = {}): DebtBalance => {
  const amount = fields.amount_cents ?? 30000
  const paid = fields.paid_cents ?? 0
  return {
    id,
    user_id: 'u',
    person_id: 'ana',
    direction: 'owed_to_me',
    i_owe_kind: null,
    amount_cents: amount,
    description: null,
    occurred_on: '2026-12-01',
    transaction_id: 'tx',
    category_id: null,
    created_at: '2026-12-01T00:00:00Z',
    paid_cents: paid,
    pending_cents: amount - paid,
    transaction_description: null,
    transaction_merchant: null,
    transaction_category_id: 'cat-food',
    transaction_amount_cents: 90000,
    ...fields,
  }
}

const row = (personId: string, amount: string, extra: Partial<ShareRow> = {}): ShareRow => ({
  personId,
  amount,
  paidCents: 0,
  ...extra,
})

describe('shares', () => {
  it('reads saved shares as rows', () => {
    expect(shareRowsFromDb([debt('d', { person_id: 'beto', amount_cents: 30000, paid_cents: 10000 })])).toEqual([
      { personId: 'beto', amount: '300.00', paidCents: 10000 },
    ])
  })

  it('turns rows into shares, dropping empty ones', () => {
    expect(sharesToDb([row('ana', '300'), row('', ''), row('beto', '200.50')], 90000)).toEqual({
      shares: [
        { person_id: 'ana', amount_cents: 30000 },
        { person_id: 'beto', amount_cents: 20050 },
      ],
    })
  })

  it('a full share follows the amount of the expense', () => {
    const rows = [row('ana', '', { full: true })]
    expect(sharesSum(rows, 100000)).toBe(100000)
    expect(sharesToDb(rows, 100000)).toEqual({ shares: [{ person_id: 'ana', amount_cents: 100000 }] })
  })

  it.each([
    [[row('', '100')], 'Elige a la persona de cada parte.'],
    [[row('ana', '0')], 'Cada parte necesita un monto mayor a cero.'],
    [[row('ana', '100'), row('ana', '50')], 'Repetiste a una persona.'],
    [[row('ana', '50', { paidCents: 10000 })], 'Una parte no puede ser menor que lo que ya te pagaron ($100.00).'],
    [[row('ana', '600'), row('beto', '400')], 'Lo que te deben pasa del gasto por $100.00.'],
  ])('refuses invalid rows (%#)', (rows, error) => {
    expect(sharesToDb(rows, 90000)).toEqual({ error })
  })
})

describe('payments', () => {
  const open = [
    debt('dinner', { paid_cents: 10000, occurred_on: '2026-11-20' }),
    debt('lunch', { amount_cents: 15000, occurred_on: '2026-12-02' }),
  ]
  const settledByThis = debt('taxi', { amount_cents: 5000, paid_cents: 5000, occurred_on: '2026-11-01' })
  const ownPayments: DebtPayment[] = [
    { id: 'p', user_id: 'u', debt_id: 'taxi', transaction_id: 'me', amount_cents: 5000, created_at: '' },
  ]

  it('gives back what the movement already paid when editing it', () => {
    const candidates = candidateDebts(open, [settledByThis], ownPayments)
    expect(candidates.find((d) => d.id === 'taxi')).toMatchObject({ paid_cents: 0, pending_cents: 5000 })
    expect(candidates.find((d) => d.id === 'dinner')).toMatchObject({ pending_cents: 20000 })
  })

  it('remembers who the movement paid', () => {
    expect(paymentChoiceFromDb([settledByThis], ownPayments)).toEqual({ personId: 'ana', cls: 'refund' })
    expect(paymentChoiceFromDb([], [])).toBeNull()
  })

  it('plans the payment oldest first and turns it into rows to save', () => {
    const candidates = candidateDebts(open, [settledByThis], ownPayments)
    const plan = paymentPlan({ personId: 'ana', cls: 'refund' }, candidates, 'income', 30000)
    expect(plan?.allocations).toEqual([
      { debtId: 'taxi', amountCents: 5000 },
      { debtId: 'dinner', amountCents: 20000 },
      { debtId: 'lunch', amountCents: 5000 },
    ])
    expect(plan?.option.pendingCents).toBe(40000)
    expect(paymentsToDb(plan!)).toEqual([
      { debt_id: 'taxi', amount_cents: 5000 },
      { debt_id: 'dinner', amount_cents: 20000 },
      { debt_id: 'lunch', amount_cents: 5000 },
    ])
  })

  it('has no plan without a choice or a matching debt', () => {
    expect(paymentPlan(null, open, 'income', 100)).toBeNull()
    expect(paymentPlan({ personId: 'ana', cls: 'settlement' }, open, 'income', 100)).toBeNull()
    expect(paymentPlan({ personId: 'ana', cls: 'refund' }, open, 'expense', 100)).toBeNull()
  })
})

describe('resolvePrefill', () => {
  const categories = [
    { id: 'cat-loans', kind: 'expense', role: 'loans', is_refund: false, archived: false },
    { id: 'cat-refund', kind: 'income', role: null, is_refund: true, archived: false },
    { id: 'cat-collect', kind: 'income', role: 'debt_settlement', is_refund: false, archived: false },
  ] as Category[]

  it('"Le presté" is an expense in Préstamos owed in full', () => {
    expect(resolvePrefill({ kind: 'loan', personId: 'ana' }, categories, [])).toEqual({
      type: 'expense',
      categoryId: 'cat-loans',
      shares: [{ personId: 'ana', amount: '', paidCents: 0, full: true }],
      payment: null,
    })
  })

  it('"Te pagó" pays the class of the oldest open debt, in its category', () => {
    const open = [
      debt('share', { occurred_on: '2026-12-05' }),
      debt('noted', { transaction_id: null, occurred_on: '2026-11-01' }),
    ]
    expect(resolvePrefill({ kind: 'payment', personId: 'ana', type: 'income' }, categories, open)).toEqual({
      type: 'income',
      categoryId: 'cat-collect',
      shares: [],
      payment: { personId: 'ana', cls: 'settlement' },
    })
  })
})
