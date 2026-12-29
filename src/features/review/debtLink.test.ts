import { describe, expect, it } from 'vitest'
import type { Category, DebtBalance, Person, ReviewTransaction } from '../../lib/types'
import type { PaymentSuggestion } from '../people/debts'
import { likelyPayer, linkInput, needsSpread, suggestionText } from './debtLink'

// Fake test data only.
const category = (id: string, fields: Partial<Category>): Category =>
  ({ id, name: id, kind: 'expense', is_refund: false, archived: false, role: null, ...fields }) as Category

const categories = [
  category('food', {}),
  category('refund', { kind: 'income', is_refund: true }),
  category('settle-in', { kind: 'income', role: 'debt_settlement' }),
  category('settle-out', { role: 'debt_settlement' }),
]

const debt = (id: string, fields: Partial<DebtBalance>): DebtBalance =>
  ({
    id,
    person_id: 'p1',
    direction: 'owed_to_me',
    i_owe_kind: null,
    amount_cents: 30000,
    paid_cents: 0,
    pending_cents: 30000,
    occurred_on: '2026-12-01',
    created_at: '2026-12-01T00:00:00Z',
    transaction_id: null,
    transaction_category_id: null,
    category_id: null,
    ...fields,
  }) as DebtBalance

const person = { id: 'p1', name: 'Persona Uno' } as Person

const tx = (fields: Partial<ReviewTransaction>): ReviewTransaction =>
  ({
    id: 'tx-1',
    type: 'income',
    amount_cents: 20000,
    occurred_on: '2026-12-15',
    budget_month: null,
    ...fields,
  }) as ReviewTransaction

const suggestion = (kind: PaymentSuggestion['kind'], debtId: string, cents = 20000): PaymentSuggestion => ({
  person,
  kind,
  allocations: [{ debtId, amountCents: cents }],
  pendingCents: 30000,
  leftCents: 0,
  reason: 'amount',
})

describe('suggestionText', () => {
  it('says what the movement pays of what is pending', () => {
    expect(suggestionText(suggestion('owed', 'd1'))).toEqual({
      title: '¿Es el pago de Persona Uno?',
      detail: '$200.00 de $300.00 pendientes',
    })
  })
})

describe('money left over', () => {
  const debts = [debt('d1', { transaction_id: 'tx-dinner', transaction_category_id: 'food' })]
  const over: PaymentSuggestion = { ...suggestion('owed', 'd1', 30000), leftCents: 5000 }

  it('is said, and goes through the spread to choose its category', () => {
    expect(suggestionText(over).detail).toBe('$300.00 de $300.00 pendientes · sobran $50.00')
    expect(needsSpread(over)).toBe(true)
    expect(linkInput(tx({ amount_cents: 35000 }), over, categories, debts, null)).toHaveProperty('error')
  })
})

describe('likelyPayer', () => {
  const senders = [{ user_id: 'u', sender_key: 'remitente', person_id: 'p1', created_at: '' }]
  const both = [debt('d1', {}), debt('d2', { person_id: 'p2' })]

  it('is the remembered sender, or the only person who owes you', () => {
    expect(likelyPayer(' Remitente ', undefined, senders, both)).toBe('p1')
    expect(likelyPayer('Otro', undefined, senders, both)).toBeNull()
    expect(likelyPayer('Otro', undefined, senders, [both[1]])).toBe('p2')
    expect(likelyPayer('Remitente', undefined, senders, [])).toBeNull()
  })
})

describe('linkInput', () => {
  it('pays a share back as a refund split to the expense category', () => {
    const debts = [debt('d1', { transaction_id: 'tx-dinner', transaction_category_id: 'food' })]
    const result = linkInput(tx({}), suggestion('owed', 'd1'), categories, debts, null)
    expect(result).toEqual({
      input: {
        id: 'tx-1',
        fromStatus: 'pending_review',
        fields: {
          status: 'confirmed',
          amount_cents: 20000,
          category_id: 'refund',
          budget_month: null,
          refund_splits: [{ category_id: 'food', amount_cents: 20000 }],
        },
        payments: [{ debt_id: 'd1', amount_cents: 20000 }],
        rememberSender: false,
      },
    })
  })

  it('passes on the "Recordar esta cuenta" switch', () => {
    const debts = [debt('d1', { transaction_id: 'tx-dinner', transaction_category_id: 'food' })]
    const result = linkInput(tx({}), suggestion('owed', 'd1'), categories, debts, null, true)
    expect(result).toMatchObject({ input: { rememberSender: true } })
  })

  it('keeps the card budget month for a refund', () => {
    const debts = [debt('d1', { transaction_id: 'tx-dinner', transaction_category_id: 'food' })]
    const result = linkInput(tx({}), suggestion('owed', 'd1'), categories, debts, '2026-11')
    expect(result).toMatchObject({ input: { fields: { budget_month: '2026-11-01' } } })
  })

  it('collects a debt without a movement in "Cobro de deuda", without splits', () => {
    const result = linkInput(tx({}), suggestion('owed', 'd1'), categories, [debt('d1', {})], null)
    expect(result).toMatchObject({ input: { fields: { category_id: 'settle-in', refund_splits: [] } } })
  })

  it('pays what you owe in the debt category or in "Pago de deuda"', () => {
    const mine = debt('d1', { direction: 'i_owe', i_owe_kind: 'expense', category_id: 'food' })
    const borrowed = debt('d2', { direction: 'i_owe', i_owe_kind: 'borrowed' })
    const out = tx({ type: 'expense' })
    expect(linkInput(out, suggestion('i_owe_expense', 'd1'), categories, [mine], null)).toMatchObject({
      input: { fields: { category_id: 'food', budget_month: null } },
    })
    expect(linkInput(out, suggestion('i_owe_borrowed', 'd2'), categories, [borrowed], null)).toMatchObject({
      input: { fields: { category_id: 'settle-out' } },
    })
  })

  it('says so when the system category is missing', () => {
    const result = linkInput(tx({}), suggestion('owed', 'd1'), [categories[0]], [debt('d1', {})], null)
    expect(result).toHaveProperty('error')
  })
})
