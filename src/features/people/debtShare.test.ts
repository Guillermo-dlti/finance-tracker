import { describe, expect, it } from 'vitest'
import type { Category, DebtBalance } from '../../lib/types'
import { debtShareText } from './debtShare'

// Invented names and amounts.
const debt = (over: Partial<DebtBalance>): DebtBalance => ({
  id: 'd',
  user_id: 'u',
  person_id: 'p',
  direction: 'owed_to_me',
  i_owe_kind: null,
  amount_cents: 30000,
  description: null,
  occurred_on: '2026-12-10',
  transaction_id: null,
  category_id: null,
  created_at: '2026-12-10T00:00:00Z',
  paid_cents: 0,
  pending_cents: 30000,
  transaction_description: null,
  transaction_merchant: null,
  transaction_category_id: null,
  transaction_amount_cents: null,
  ...over,
})

const categories = new Map<string, Category>()

describe('debtShareText', () => {
  it('lists the pending debts in their favor, oldest first, with the total', () => {
    const text = debtShareText({
      name: 'Ana',
      debts: [
        debt({ id: 'a', description: 'Cena', occurred_on: '2026-12-10' }),
        debt({
          id: 'b',
          description: 'Boletos',
          occurred_on: '2026-11-02',
          amount_cents: 50000,
          paid_cents: 20000,
          pending_cents: 30000,
        }),
      ],
      iOweCents: 0,
      categoriesById: categories,
    })
    expect(text).toBe(
      [
        'Hola Ana 👋 Te paso el resumen de lo que tenemos pendiente:',
        '· Boletos (2 nov): $500.00 (ya me diste $200.00, faltan $300.00)',
        '· Cena (10 dic): $300.00',
        'Total: $600.00',
      ].join('\n'),
    )
  })

  it('leaves out settled debts and the ones you owe', () => {
    const text = debtShareText({
      name: ' Beto ',
      debts: [
        debt({ id: 'a', description: 'Taxi', amount_cents: 12050, pending_cents: 12050 }),
        debt({ id: 'b', description: 'Pizza', paid_cents: 30000, pending_cents: 0 }),
        debt({ id: 'c', description: 'Café', direction: 'i_owe', i_owe_kind: 'borrowed' }),
      ],
      iOweCents: 0,
      categoriesById: categories,
    })
    expect(text).toBe(
      [
        'Hola Beto 👋 Te paso el resumen de lo que tenemos pendiente:',
        '· Taxi (10 dic): $120.50',
        'Total: $120.50',
      ].join('\n'),
    )
  })

  it('titles a debt like the list does: by its expense when it has no description', () => {
    const text = debtShareText({
      name: 'Ana',
      debts: [debt({ transaction_id: 'tx', transaction_description: 'Comida de prueba' })],
      iOweCents: 0,
      categoriesById: categories,
    })
    expect(text).toContain('· Comida de prueba (10 dic): $300.00')
  })

  it('takes off what you owe them, so the total is the net', () => {
    const text = debtShareText({
      name: 'Ana',
      debts: [debt({ description: 'Cena' })],
      iOweCents: 10000,
      categoriesById: categories,
    })
    expect(text).toBe(
      [
        'Hola Ana 👋 Te paso el resumen de lo que tenemos pendiente:',
        '· Cena (10 dic): $300.00',
        '· Menos lo que yo te debo: -$100.00',
        'Total: $200.00',
      ].join('\n'),
    )
  })

  it('is null when, net, they owe you nothing', () => {
    expect(debtShareText({ name: 'Ana', debts: [], iOweCents: 0, categoriesById: categories })).toBeNull()
    expect(
      debtShareText({
        name: 'Ana',
        debts: [debt({ paid_cents: 30000, pending_cents: 0 })],
        iOweCents: 0,
        categoriesById: categories,
      }),
    ).toBeNull()
    expect(
      debtShareText({ name: 'Ana', debts: [debt({})], iOweCents: 30000, categoriesById: categories }),
    ).toBeNull()
  })
})
