// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { classify, type AccountRef } from './classify'
import type { ParsedEmail } from './parsers/santander'

const credit: AccountRef = { id: 'tdc', type: 'credit', last_four: ['1111'], archived: false }
const debit: AccountRef = {
  id: 'debit',
  type: 'debit',
  last_four: ['2222', '3333'],
  archived: false,
}
const cash: AccountRef = { id: 'cash', type: 'cash', last_four: [], archived: false }
const accounts = [credit, debit, cash]

const date = '2027-01-05'

describe('classify', () => {
  it('turns a credit card purchase into an expense on the card', () => {
    const parsed: ParsedEmail = {
      kind: 'credit_purchase',
      lastFour: '1111',
      amountCents: 123450,
      date,
      merchant: '  CAFETERIA   EJEMPLO SA ',
    }
    expect(classify(parsed, accounts)).toEqual({
      draft: {
        type: 'expense',
        amount_cents: 123450,
        occurred_on: date,
        account_id: 'tdc',
        to_account_id: null,
        description: 'CAFETERIA EJEMPLO SA',
        merchant: 'CAFETERIA EJEMPLO SA',
        concept: null,
      },
    })
  })

  it('finds the debit account by the card last four', () => {
    const parsed: ParsedEmail = {
      kind: 'debit_purchase',
      lastFour: '2222',
      amountCents: 8500,
      date,
      merchant: 'TIENDA DE PRUEBA MX',
    }
    expect(classify(parsed, accounts)).toMatchObject({
      draft: { type: 'expense', account_id: 'debit' },
    })
  })

  it('turns an SPEI into an income with bank and concept', () => {
    const parsed: ParsedEmail = {
      kind: 'spei_in',
      lastFour: '3333',
      amountCents: 50000,
      date,
      bank: 'BANCO EJEMPLO',
      concept: 'Pago de prueba',
      senderLastFour: '4444',
    }
    expect(classify(parsed, accounts)).toEqual({
      draft: {
        type: 'income',
        amount_cents: 50000,
        occurred_on: date,
        account_id: 'debit',
        to_account_id: null,
        description: 'BANCO EJEMPLO · Pago de prueba',
        merchant: 'SPEI BANCO EJEMPLO 4444',
        concept: 'Pago de prueba',
      },
    })
  })

  it('keeps the concept normalized, to tell apart deposits from the same sender', () => {
    const parsed: ParsedEmail = {
      kind: 'spei_in',
      lastFour: '3333',
      amountCents: 100,
      date,
      bank: 'BANCO EJEMPLO',
      concept: '  Renta   depto ',
      senderLastFour: '4444',
    }
    expect(classify(parsed, accounts)).toMatchObject({
      draft: { merchant: 'SPEI BANCO EJEMPLO 4444', concept: 'Renta depto' },
    })
  })

  it('describes an SPEI without details', () => {
    const parsed: ParsedEmail = {
      kind: 'spei_in',
      lastFour: '3333',
      amountCents: 100,
      date,
      bank: null,
      concept: null,
      senderLastFour: null,
    }
    expect(classify(parsed, accounts)).toMatchObject({
      draft: { description: 'Abono SPEI', merchant: 'SPEI', concept: null },
    })
  })

  it('turns a transfer to someone else into an expense', () => {
    const parsed: ParsedEmail = {
      kind: 'transfer_out',
      fromLastFour: '3333',
      toLastFour: '5555',
      toBank: 'BANCO EJEMPLO',
      amountCents: 15000,
      date,
    }
    expect(classify(parsed, accounts)).toEqual({
      draft: {
        type: 'expense',
        amount_cents: 15000,
        occurred_on: date,
        account_id: 'debit',
        to_account_id: null,
        description: 'Transferencia a BANCO EJEMPLO ·5555',
        merchant: 'TRANSFERENCIA BANCO EJEMPLO 5555',
        concept: null,
      },
    })
  })

  it('turns a transfer to my own account into a transfer', () => {
    const parsed: ParsedEmail = {
      kind: 'transfer_out',
      fromLastFour: '3333',
      toLastFour: '1111',
      toBank: 'SANTANDER',
      amountCents: 15000,
      date,
    }
    expect(classify(parsed, accounts)).toMatchObject({
      draft: { type: 'transfer', account_id: 'debit', to_account_id: 'tdc', merchant: null },
    })
  })

  it('rejects a transfer between two last fours of the same account', () => {
    const parsed: ParsedEmail = {
      kind: 'transfer_out',
      fromLastFour: '3333',
      toLastFour: '2222',
      toBank: null,
      amountCents: 100,
      date,
    }
    expect(classify(parsed, accounts)).toMatchObject({ error: 'no_account' })
  })

  it('turns a card payment into a transfer from debit with no amount', () => {
    const parsed: ParsedEmail = { kind: 'card_payment', cardLastFour: '1111', date }
    expect(classify(parsed, accounts)).toEqual({
      draft: {
        type: 'transfer',
        amount_cents: null,
        occurred_on: date,
        account_id: 'debit',
        to_account_id: 'tdc',
        description: 'Pago de tarjeta',
        merchant: null,
        concept: null,
      },
    })
  })

  it('needs exactly one debit account for a card payment', () => {
    const parsed: ParsedEmail = { kind: 'card_payment', cardLastFour: '1111', date }
    const other: AccountRef = { ...debit, id: 'debit2', last_four: ['9999'] }
    expect(classify(parsed, [credit, cash])).toMatchObject({ error: 'no_account' })
    expect(classify(parsed, [credit, debit, other])).toMatchObject({ error: 'no_account' })
    // An archived debit account does not count.
    expect(classify(parsed, [credit, debit, { ...other, archived: true }])).toMatchObject({
      draft: { account_id: 'debit' },
    })
  })

  it('reports an unknown last four', () => {
    const parsed: ParsedEmail = {
      kind: 'credit_purchase',
      lastFour: '8888',
      amountCents: 100,
      date,
      merchant: 'X',
    }
    expect(classify(parsed, accounts)).toEqual({
      error: 'no_account',
      detail: 'Ninguna cuenta activa tiene la terminación 8888',
    })
  })

  it('ignores archived accounts', () => {
    const parsed: ParsedEmail = {
      kind: 'credit_purchase',
      lastFour: '1111',
      amountCents: 100,
      date,
      merchant: 'X',
    }
    expect(classify(parsed, [{ ...credit, archived: true }])).toMatchObject({
      error: 'no_account',
    })
  })
})
