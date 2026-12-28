import { describe, expect, it } from 'vitest'
import type { Category, DebtBalance } from '../../lib/types'
import {
  defaultSurplusCategoryId,
  editsFor,
  incomePaymentFields,
  spreadPayment,
  surplusCategories,
  surplusFromDb,
  toggleDebt,
  type DebtEdits,
  type IncomePaymentInput,
} from './personPayment'

// Fake test data only.
const category = (id: string, name: string, fields: Partial<Category> = {}) =>
  ({ id, name, kind: 'income', is_refund: false, archived: false, role: null, ...fields }) as Category
const categories = [
  category('food', 'Comida', { kind: 'expense' }),
  category('home', 'Casa', { kind: 'expense' }),
  category('salary', 'Sueldo'),
  category('other', 'Otros ingresos'),
  category('refund', 'Reembolso', { is_refund: true }),
  category('collect', 'Cobro de deuda', { role: 'debt_settlement' }),
]

const debt = (id: string, on: string, cents: number, fields: Partial<DebtBalance> = {}) =>
  ({
    id,
    person_id: 'ana',
    direction: 'owed_to_me',
    i_owe_kind: null,
    amount_cents: cents,
    paid_cents: 0,
    pending_cents: cents,
    occurred_on: on,
    created_at: `${on}T00:00:00Z`,
    transaction_id: `tx-${id}`,
    transaction_category_id: 'food',
    category_id: null,
    ...fields,
  }) as DebtBalance

const dinner = debt('dinner', '2026-10-03', 30000)
const house = debt('house', '2026-10-05', 20000, { transaction_category_id: 'home' })
const noted = debt('noted', '2026-10-06', 40000, { transaction_id: null, transaction_category_id: null })

const cents = (s: ReturnType<typeof spreadPayment>) => s.lines.map((l) => l.cents)

describe('spreadPayment', () => {
  it('settles from the oldest to the newest and leaves the last one partial', () => {
    const s = spreadPayment(60000, [noted, house, dinner])
    expect(s.lines.map((l) => [l.debt.id, l.cents, l.checked])).toEqual([
      ['dinner', 30000, true],
      ['house', 20000, true],
      ['noted', 10000, true],
    ])
    expect(s).toMatchObject({ leftCents: 0, error: null })
  })

  it('leaves over what no debt needs, and does not mark what it did not reach', () => {
    expect(spreadPayment(62500, [dinner, house])).toMatchObject({ leftCents: 12500, error: null })
    expect(spreadPayment(30000, [dinner, house]).lines[1]).toMatchObject({ checked: false, amount: '' })
  })

  it('keeps what was typed and spreads the rest; an unmarked debt gets nothing', () => {
    const debts = [dinner, house, noted]
    expect(cents(spreadPayment(50000, debts, { dinner: { amount: '100' } }))).toEqual([10000, 20000, 20000])
    const off = spreadPayment(50000, debts, { dinner: 'off', noted: 'off' })
    expect(cents(off)).toEqual([0, 20000, 0])
    expect(off.leftCents).toBe(30000)
  })

  it.each([
    [null, {}, 'Escribe el monto del pago.'],
    [50000, { dinner: 'off', house: 'off' }, 'Marca al menos una deuda.'],
    [50000, { dinner: { amount: '' } }, 'Escribe cuánto va a cada deuda marcada.'],
    [50000, { dinner: { amount: '301' } }, 'Una deuda recibe $301.00 y solo le faltan $300.00.'],
    [25000, { dinner: { amount: '200' }, house: { amount: '100' } }, 'Repartiste $50.00 más que el pago.'],
  ] as const)('says what is wrong (%#)', (amount, edits, error) => {
    expect(spreadPayment(amount, [dinner, house], edits).error).toBe(error)
  })

  it('debts plus what is left over always add up to the payment', () => {
    const cases: DebtEdits[] = [{}, { house: 'off' }, { dinner: { amount: '12.34' } }]
    for (const edits of cases) {
      const s = spreadPayment(77777, [dinner, house, noted], edits)
      expect(cents(s).reduce((a, b) => a + b, 0) + s.leftCents).toBe(77777)
    }
  })
})

describe('toggleDebt', () => {
  const debts = [dinner, house]
  it('unmarking sends the money to the next debt', () => {
    const edits = toggleDebt(30000, debts, {}, 'dinner', false)
    expect(cents(spreadPayment(30000, debts, edits))).toEqual([0, 20000])
    // Marking it again goes back to the automatic spread.
    expect(toggleDebt(30000, debts, edits, 'dinner', true)).toEqual({})
  })

  it('marking a debt the money did not reach takes it from the automatic ones', () => {
    const edits = toggleDebt(30000, debts, {}, 'house', true)
    expect(cents(spreadPayment(30000, debts, edits))).toEqual([10000, 20000])
  })

  it('asks for the amount when everything was typed already', () => {
    const edits = toggleDebt(30000, debts, { dinner: { amount: '300' } }, 'house', true)
    expect(edits.house).toEqual({ amount: '' })
  })
})

describe('editsFor', () => {
  it('is empty for the automatic spread and explicit for another one', () => {
    expect(editsFor(40000, [dinner, house], [
      { debtId: 'dinner', amountCents: 30000 },
      { debtId: 'house', amountCents: 10000 },
    ])).toEqual({})
    const edits = editsFor(20000, [dinner, house], [{ debtId: 'house', amountCents: 20000 }])
    expect(cents(spreadPayment(20000, [dinner, house], edits))).toEqual([0, 20000])
  })
})

describe('what is left over', () => {
  it('goes to the general income category by default, or has to be chosen', () => {
    expect(defaultSurplusCategoryId(categories)).toBe('other')
    expect(defaultSurplusCategoryId([...categories, category('in', 'Ingreso')])).toBe('in')
    expect(defaultSurplusCategoryId([categories[2]])).toBeNull()
  })

  it('cannot go to "Cobro de deuda" nor to an expense', () => {
    expect(surplusCategories(categories, null).map((c) => c.id)).toEqual(['salary', 'other', 'refund'])
  })

  it('is read back from a saved payment', () => {
    const parts = [
      { category_id: 'collect', amount_cents: 100 },
      { category_id: 'other', amount_cents: 200, budget_month: '2026-12-01' },
    ]
    expect(surplusFromDb({ amount_cents: 900, category_id: 'refund', income_parts: parts }, [], categories)).toEqual({
      categoryId: 'other',
      budgetMonth: '2026-12',
    })
    const paid = [{ amount_cents: 500 }]
    expect(surplusFromDb({ amount_cents: 900, category_id: 'refund' }, paid, categories)?.categoryId).toBe('refund')
    expect(surplusFromDb({ amount_cents: 500, category_id: 'refund' }, paid, categories)).toBeNull()
  })
})

describe('incomePaymentFields', () => {
  const build = (amountCents: number, debts: DebtBalance[], extra: Partial<IncomePaymentInput> = {}) =>
    incomePaymentFields({
      amountCents,
      date: '2026-11-10',
      allocations: spreadPayment(amountCents, debts).allocations,
      debts,
      categories,
      budgetMonth: null,
      surplus: { categoryId: 'other', budgetMonth: null },
      ...extra,
    })

  it('two debts of expenses with money left over: a refund by category plus an income', () => {
    expect(build(60000, [dinner, house])).toEqual({
      fields: {
        category_id: 'refund',
        budget_month: null,
        refund_splits: [
          { category_id: 'food', amount_cents: 30000 },
          { category_id: 'home', amount_cents: 20000 },
        ],
      },
      parts: [{ category_id: 'other', amount_cents: 10000 }],
    })
  })

  it('mixed debts: the one without a movement goes to its "Cobro de deuda" part', () => {
    expect(build(75000, [dinner, noted])).toEqual({
      fields: {
        category_id: 'refund',
        budget_month: null,
        refund_splits: [{ category_id: 'food', amount_cents: 30000 }],
      },
      parts: [
        { category_id: 'collect', amount_cents: 40000 },
        { category_id: 'other', amount_cents: 5000 },
      ],
    })
  })

  it('one kind of debt and nothing left over needs no parts, as before', () => {
    expect(build(40000, [noted])).toMatchObject({ fields: { category_id: 'collect', refund_splits: [] }, parts: [] })
    expect(build(10000, [dinner])).toMatchObject({ fields: { category_id: 'refund' }, parts: [] })
  })

  it('money left over as a refund stays in the refund, split by hand or not', () => {
    const surplus = { categoryId: 'refund', budgetMonth: null }
    expect(build(35000, [dinner], { surplus, surplusSplits: [{ category_id: 'home', amount_cents: 2000 }] })).toMatchObject({
      fields: {
        refund_splits: [
          { category_id: 'home', amount_cents: 2000 },
          { category_id: 'food', amount_cents: 30000 },
        ],
      },
      parts: [],
    })
    expect(build(45000, [noted], { surplus })).toMatchObject({
      fields: { category_id: 'refund', refund_splits: [] },
      parts: [{ category_id: 'collect', amount_cents: 40000 }],
    })
  })

  it('the refund and what is left over each keep their own month', () => {
    const result = build(35000, [dinner], {
      date: '2026-11-29',
      budgetMonth: '2026-10',
      surplus: { categoryId: 'other', budgetMonth: '2026-11' },
    })
    expect(result).toMatchObject({
      fields: { budget_month: '2026-10-01' },
      parts: [{ budget_month: '2026-11-01' }],
    })
  })

  it('asks for the category of what is left over', () => {
    expect(build(35000, [dinner], { surplus: { categoryId: null, budgetMonth: null } })).toEqual({
      error: 'Elige la categoría del sobrante.',
    })
  })
})
