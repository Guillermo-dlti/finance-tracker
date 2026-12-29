import { describe, expect, it } from 'vitest'
import type { Category, DebtBalance, Person, PersonSender } from '../../lib/types'
import {
  addSplits,
  allocatePayment,
  categoryFitsClass,
  debtClass,
  debtSplits,
  paymentCategoryId,
  paymentOptions,
  paymentSuggestion,
  personSummary,
  removeSplits,
  senderKey,
  splitEqually,
} from './debts'

const NOW = '2026-12-01T00:00:00Z'

function debt(id: string, fields: Partial<DebtBalance> = {}): DebtBalance {
  const amount = fields.amount_cents ?? 10000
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
    transaction_id: 'tx-dinner',
    category_id: null,
    created_at: NOW,
    paid_cents: paid,
    pending_cents: amount - paid,
    transaction_description: 'Cena',
    transaction_merchant: null,
    transaction_category_id: 'cat-food',
    transaction_amount_cents: 90000,
    ...fields,
  }
}

function category(id: string, fields: Partial<Category>): Category {
  return {
    id,
    user_id: 'u',
    name: id,
    kind: 'expense',
    icon: '',
    color: '#000000',
    sort_order: 0,
    archived: false,
    is_refund: false,
    is_fixed: false,
    role: null,
    created_at: NOW,
    updated_at: NOW,
    ...fields,
  }
}

const categories: Category[] = [
  category('cat-food', {}),
  category('cat-loans', { role: 'loans' }),
  category('cat-pay', { role: 'debt_settlement' }),
  category('cat-old-refund', { kind: 'income', is_refund: true, archived: true }),
  category('cat-refund', { kind: 'income', is_refund: true }),
  category('cat-collect', { kind: 'income', role: 'debt_settlement' }),
  category('cat-salary', { kind: 'income' }),
]

const person = (id: string, name: string): Person => ({
  id,
  user_id: 'u',
  name,
  archived: false,
  created_at: NOW,
  updated_at: NOW,
})
const people = [person('ana', 'Persona Uno'), person('beto', 'Persona Dos')]

describe('debtClass', () => {
  it('tells the four classes apart', () => {
    expect(debtClass(debt('a'))).toBe('refund')
    expect(debtClass(debt('a', { transaction_id: null }))).toBe('settlement')
    expect(debtClass(debt('a', { direction: 'i_owe', transaction_id: null, i_owe_kind: 'expense' }))).toBe(
      'i_owe_expense',
    )
    expect(debtClass(debt('a', { direction: 'i_owe', transaction_id: null, i_owe_kind: 'borrowed' }))).toBe(
      'i_owe_borrowed',
    )
  })
})

describe('allocatePayment', () => {
  const older = debt('older', { occurred_on: '2026-11-01', amount_cents: 30000, paid_cents: 10000 })
  const newer = debt('newer', { occurred_on: '2026-12-05', amount_cents: 50000 })

  it('pays the oldest debt first', () => {
    expect(allocatePayment(25000, [newer, older])).toEqual({
      allocations: [
        { debtId: 'older', amountCents: 20000 },
        { debtId: 'newer', amountCents: 5000 },
      ],
      leftCents: 0,
    })
  })

  it('pays one debt exactly', () => {
    expect(allocatePayment(20000, [older]).allocations).toEqual([{ debtId: 'older', amountCents: 20000 }])
  })

  it('keeps what is left after paying everything', () => {
    expect(allocatePayment(100000, [older, newer]).leftCents).toBe(30000)
  })

  it('skips debts already paid and breaks ties by when they were noted', () => {
    const paid = debt('paid', { occurred_on: '2026-10-01', paid_cents: 10000 })
    const a = debt('a', { created_at: '2026-12-02T00:00:00Z' })
    const b = debt('b', { created_at: '2026-12-01T00:00:00Z' })
    expect(allocatePayment(15000, [paid, a, b]).allocations).toEqual([
      { debtId: 'b', amountCents: 10000 },
      { debtId: 'a', amountCents: 5000 },
    ])
  })
})

describe('paymentOptions', () => {
  const debts = [
    debt('share', { occurred_on: '2026-12-05' }),
    debt('noted', { transaction_id: null, occurred_on: '2026-11-01', amount_cents: 40000 }),
    debt('other', { person_id: 'beto' }),
    debt('mine', { direction: 'i_owe', transaction_id: null, i_owe_kind: 'expense', category_id: 'cat-food' }),
    debt('done', { paid_cents: 10000 }),
  ]

  it('puts together everything a person owes you, oldest first', () => {
    const options = paymentOptions(debts, 'ana', 'income')
    expect(options.map((o) => [o.kind, o.pendingCents, o.debts.map((d) => d.id)])).toEqual([
      ['owed', 50000, ['noted', 'share']],
    ])
  })

  it('expenses pay what you owe', () => {
    expect(paymentOptions(debts, 'ana', 'expense').map((o) => o.kind)).toEqual(['i_owe_expense'])
  })
})

describe('payment categories', () => {
  it('picks the category of each class', () => {
    expect(paymentCategoryId('refund', [], categories)).toBe('cat-refund')
    expect(paymentCategoryId('settlement', [], categories)).toBe('cat-collect')
    expect(paymentCategoryId('i_owe_borrowed', [], categories)).toBe('cat-pay')
    expect(
      paymentCategoryId('i_owe_expense', [debt('d', { category_id: 'cat-food' })], categories),
    ).toBe('cat-food')
  })

  it('checks a category against a class like the database', () => {
    const byId = new Map(categories.map((c) => [c.id, c]))
    expect(categoryFitsClass('refund', byId.get('cat-refund'))).toBe(true)
    expect(categoryFitsClass('refund', byId.get('cat-salary'))).toBe(false)
    expect(categoryFitsClass('settlement', byId.get('cat-collect'))).toBe(true)
    expect(categoryFitsClass('i_owe_expense', byId.get('cat-food'))).toBe(true)
    expect(categoryFitsClass('i_owe_expense', byId.get('cat-loans'))).toBe(false)
    expect(categoryFitsClass('i_owe_borrowed', byId.get('cat-pay'))).toBe(true)
    expect(categoryFitsClass('i_owe_borrowed', undefined)).toBe(false)
  })
})

describe('refund splits', () => {
  const debts = [
    debt('dinner', { transaction_category_id: 'cat-food' }),
    debt('lunch', { transaction_category_id: 'cat-food' }),
    debt('loan', { transaction_category_id: 'cat-loans' }),
  ]

  it('sends each part to the category of its expense, one entry per category', () => {
    expect(
      debtSplits(
        [
          { debtId: 'dinner', amountCents: 3000 },
          { debtId: 'lunch', amountCents: 2000 },
          { debtId: 'loan', amountCents: 10000 },
        ],
        debts,
      ),
    ).toEqual([
      { category_id: 'cat-food', amount_cents: 5000 },
      { category_id: 'cat-loans', amount_cents: 10000 },
    ])
  })

  it('adds to and removes from a split typed by hand', () => {
    const manual = [{ category_id: 'cat-food', amount_cents: 1000 }]
    const fromDebts = [
      { category_id: 'cat-food', amount_cents: 5000 },
      { category_id: 'cat-loans', amount_cents: 2000 },
    ]
    const merged = addSplits(manual, fromDebts)
    expect(merged).toEqual([
      { category_id: 'cat-food', amount_cents: 6000 },
      { category_id: 'cat-loans', amount_cents: 2000 },
    ])
    expect(removeSplits(merged, fromDebts)).toEqual(manual)
  })
})

describe('splitEqually', () => {
  it('gives each person an equal part and keeps the odd cents with you', () => {
    expect(splitEqually(100000, 2)).toEqual([33333, 33333])
    expect(splitEqually(90000, 1)).toEqual([45000])
  })

  it('needs people and an amount', () => {
    expect(splitEqually(90000, 0)).toEqual([])
    expect(splitEqually(0, 2)).toEqual([])
  })
})

describe('personSummary', () => {
  it('says who owes whom', () => {
    expect(personSummary({ owed_to_me_cents: 30000, i_owe_cents: 0 })).toEqual({
      title: 'Te debe $300.00',
      detail: null,
      netCents: 30000,
    })
    expect(personSummary({ owed_to_me_cents: 0, i_owe_cents: 25000 }).title).toBe('Le debes $250.00')
    expect(personSummary({ owed_to_me_cents: 0, i_owe_cents: 0 }).title).toBe('Están a mano')
  })

  it('shows both sides and the balance when there are both', () => {
    expect(personSummary({ owed_to_me_cents: 50000, i_owe_cents: 20000 })).toEqual({
      title: 'Te debe $300.00',
      detail: 'Te debe $500.00 · le debes $200.00',
      netCents: 30000,
    })
  })
})

describe('paymentSuggestion', () => {
  const senders: PersonSender[] = [
    { user_id: 'u', sender_key: 'remitente uno', person_id: 'ana', created_at: NOW },
  ]
  const open = [
    debt('ana-dinner', { amount_cents: 30000, paid_cents: 10000, occurred_on: '2026-11-20' }),
    debt('ana-lunch', { amount_cents: 15000, occurred_on: '2026-12-02' }),
    debt('beto-loan', { person_id: 'beto', amount_cents: 100000, transaction_category_id: 'cat-loans' }),
    debt('beto-old', { person_id: 'beto', transaction_id: null, amount_cents: 7000 }),
    debt('i-owe-ana', {
      direction: 'i_owe',
      transaction_id: null,
      i_owe_kind: 'expense',
      category_id: 'cat-food',
      amount_cents: 25000,
    }),
  ]
  const income = (amount: number, merchant: string | null = null) => ({
    type: 'income' as const,
    amount_cents: amount,
    merchant,
  })

  it('suggests the person a remembered sender belongs to, whatever the amount', () => {
    const s = paymentSuggestion(income(25000, '  Remitente UNO '), open, senders, people)
    expect(s).toMatchObject({ reason: 'sender', kind: 'owed', pendingCents: 35000, leftCents: 0 })
    expect(s?.person.name).toBe('Persona Uno')
    expect(s?.allocations).toEqual([
      { debtId: 'ana-dinner', amountCents: 20000 },
      { debtId: 'ana-lunch', amountCents: 5000 },
    ])
  })

  it('suggests the debt whose pending amount matches exactly', () => {
    const s = paymentSuggestion(income(15000), open, [], people)
    expect(s).toMatchObject({ reason: 'amount', kind: 'owed' })
    expect(s?.allocations).toEqual([{ debtId: 'ana-lunch', amountCents: 15000 }])
  })

  it('suggests a person whose total matches, of one class or of everything', () => {
    const s = paymentSuggestion(income(35000), open, [], people)
    expect(s?.person.id).toBe('ana')
    expect(s?.allocations).toHaveLength(2)
    expect(paymentSuggestion(income(107000), open, [], people)).toMatchObject({
      person: { id: 'beto' },
      allocations: [{ amountCents: 100000 }, { amountCents: 7000 }],
    })
  })

  it('says what a remembered sender paid on top of their debts', () => {
    expect(paymentSuggestion(income(40000, 'remitente uno'), open, senders, people)?.leftCents).toBe(5000)
  })

  it('matches a debt without a movement by its exact amount', () => {
    expect(paymentSuggestion(income(7000), open, [], people)).toMatchObject({
      kind: 'owed',
      allocations: [{ debtId: 'beto-old', amountCents: 7000 }],
    })
  })

  it('matches expenses against what you owe', () => {
    const s = paymentSuggestion({ type: 'expense', amount_cents: 25000, merchant: null }, open, [], people)
    expect(s).toMatchObject({ kind: 'i_owe_expense', allocations: [{ debtId: 'i-owe-ana' }] })
  })

  it('suggests nothing without a match, for transfers or without an amount', () => {
    expect(paymentSuggestion(income(12345, 'otro remitente'), open, senders, people)).toBeNull()
    expect(paymentSuggestion({ type: 'transfer', amount_cents: 15000, merchant: null }, open, [], people)).toBeNull()
    expect(paymentSuggestion({ type: 'income', amount_cents: null, merchant: null }, open, [], people)).toBeNull()
    expect(paymentSuggestion(income(15000), [], [], people)).toBeNull()
  })

  it('ignores a remembered sender whose person owes nothing', () => {
    const paidUp = open.filter((d) => d.person_id !== 'ana')
    expect(paymentSuggestion(income(25000, 'remitente uno'), paidUp, senders, people)).toBeNull()
  })

  it('normalizes sender keys like the database', () => {
    expect(senderKey('  Remitente UNO ')).toBe('remitente uno')
    expect(senderKey('   ')).toBeNull()
    expect(senderKey(null)).toBeNull()
  })
})
