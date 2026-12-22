// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { IngestEvent } from '../payload'
import { toDraft } from './index'
import { cardKey, walletAccount, walletDraft } from './wallet'

// Invented data only.
const accounts = [
  { id: 'acc-credit', archived: false },
  { id: 'acc-debit', archived: false },
  { id: 'acc-old', archived: true },
]
const cards = [
  { card_name: 'Tarjeta de Prueba', account_id: 'acc-credit' },
  { card_name: 'Débito  Ejemplo', account_id: 'acc-debit' },
  { card_name: 'Tarjeta Vieja', account_id: 'acc-old' },
]
const event = (extra: Partial<IngestEvent> = {}): IngestEvent => ({
  source: 'wallet',
  occurredAt: '2027-01-10T17:30:00.000Z',
  amountCents: 8990,
  merchant: 'CAFETERIA EJEMPLO',
  card: 'Tarjeta de Prueba',
  text: null,
  ...extra,
})
const received = new Date('2027-01-10T17:31:00Z')

describe('cardKey', () => {
  it('ignores case and extra spaces', () => {
    expect(cardKey('  Débito   EJEMPLO ')).toBe('débito ejemplo')
  })
})

describe('walletAccount', () => {
  it('maps a card to its account', () => {
    expect(walletAccount('tarjeta de prueba', cards, accounts)).toBe('acc-credit')
    expect(walletAccount('DÉBITO EJEMPLO', cards, accounts)).toBe('acc-debit')
  })

  it('has no account without a mapping, without card or with an archived account', () => {
    expect(walletAccount('Otra Tarjeta', cards, accounts)).toBeNull()
    expect(walletAccount(null, cards, accounts)).toBeNull()
    expect(walletAccount('Tarjeta Vieja', cards, accounts)).toBeNull()
  })
})

describe('walletDraft', () => {
  it('is an expense on the mapped account', () => {
    expect(walletDraft(event(), cards, accounts, received)).toEqual({
      type: 'expense',
      amount_cents: 8990,
      occurred_on: '2027-01-10',
      account_id: 'acc-credit',
      to_account_id: null,
      description: 'CAFETERIA EJEMPLO',
      merchant: 'CAFETERIA EJEMPLO',
      concept: null,
    })
  })

  it('dates it in Mexico City, not UTC', () => {
    // 01:30 UTC on the 11th is still the 10th at 19:30 in Mexico City.
    const draft = walletDraft(event({ occurredAt: '2027-01-11T01:30:00.000Z' }), cards, accounts, received)
    expect(draft.occurred_on).toBe('2027-01-10')
  })

  it('uses the time it arrived when the shortcut sends none', () => {
    const late = new Date('2027-01-11T05:00:00Z') // 23:00 of the 10th in Mexico City
    expect(walletDraft(event({ occurredAt: null }), cards, accounts, late).occurred_on).toBe('2027-01-10')
  })

  it('arrives without account and with a generic description when it can', () => {
    const draft = walletDraft(event({ card: 'Otra', merchant: null }), cards, accounts, received)
    expect(draft.account_id).toBeNull()
    expect(draft.description).toBe('Pago con Wallet')
    expect(draft.merchant).toBeNull()
  })
})

describe('toDraft', () => {
  const context = { cards, accounts, receivedAt: received }

  it('reads Wallet payments', () => {
    expect(toDraft(event(), context)).toMatchObject({ draft: { type: 'expense', account_id: 'acc-credit' } })
  })

  it('has no notification reader yet', () => {
    expect(toDraft(event({ source: 'notification', text: 'Compra' }), context)).toEqual({
      unsupported: 'Sin lector de notificaciones todavía',
    })
  })
})
