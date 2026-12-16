import { describe, expect, it } from 'vitest'
import type { Category, DebtBalance } from '../../lib/types'
import { debtBudgetNote, debtKindLabel, debtSubtitle, debtTitle, paidText } from './debtText'

const base: DebtBalance = {
  id: 'd',
  user_id: 'u',
  person_id: 'p',
  direction: 'owed_to_me',
  i_owe_kind: null,
  amount_cents: 30000,
  description: null,
  occurred_on: '2026-12-10',
  transaction_id: 'tx',
  category_id: null,
  created_at: '2026-12-10T00:00:00Z',
  paid_cents: 0,
  pending_cents: 30000,
  transaction_description: 'Cena de prueba',
  transaction_merchant: 'COMERCIO DE PRUEBA',
  transaction_category_id: 'food',
  transaction_amount_cents: 90000,
}

const cat = (id: string, name: string, role: Category['role'] = null) =>
  [id, { id, name, role } as Category] as const
const categories = new Map([cat('food', 'Comida'), cat('loans', 'Préstamos', 'loans')])

describe('debt texts', () => {
  it('names each kind of debt', () => {
    expect(debtKindLabel(base, categories)).toBe('Gasto compartido')
    expect(debtKindLabel({ ...base, transaction_category_id: 'loans' }, categories)).toBe('Préstamo')
    expect(debtKindLabel({ ...base, transaction_id: null }, categories)).toBe('Sin movimiento')
    const mine = { ...base, direction: 'i_owe' as const, transaction_id: null, i_owe_kind: 'expense' as const }
    expect(debtKindLabel({ ...mine, category_id: 'food' }, categories)).toBe('Gasto tuyo · Comida')
    expect(debtKindLabel({ ...mine, i_owe_kind: 'borrowed' }, categories)).toBe('Te prestó')
  })

  it('titles a debt by its description, its expense or its kind', () => {
    expect(debtTitle({ ...base, description: 'Boletos' }, categories)).toBe('Boletos')
    expect(debtTitle(base, categories)).toBe('Cena de prueba')
    expect(debtTitle({ ...base, transaction_description: null }, categories)).toBe('COMERCIO DE PRUEBA')
    expect(
      debtTitle({ ...base, transaction_id: null, transaction_description: null, transaction_merchant: null }, categories),
    ).toBe('Sin movimiento')
  })

  it('dates the subtitle and says what was paid', () => {
    expect(debtSubtitle(base, categories)).toBe('10 dic · Gasto compartido')
    expect(paidText(base)).toBeNull()
    expect(paidText({ paid_cents: 10000, amount_cents: 30000 })).toBe('Pagado $100.00 de $300.00')
  })

  it('explains what a debt noted by hand does to the budget', () => {
    expect(debtBudgetNote('owed_to_me', null, null)).toMatch(/el cobro no cuenta como ingreso/)
    expect(debtBudgetNote('i_owe', 'expense', 'Comida')).toMatch(/el pago cuenta como gasto en Comida\.$/)
    expect(debtBudgetNote('i_owe', 'borrowed', null)).toMatch(/el pago no cuenta en tu presupuesto/)
    expect(debtBudgetNote('i_owe', null, null)).toBeNull()
  })
})
