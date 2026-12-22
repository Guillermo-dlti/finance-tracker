// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { parseEventAmount, readEvent } from './payload'

// Invented data only.
const NOW = new Date('2027-01-10T18:00:00Z')

describe('parseEventAmount', () => {
  it.each([
    ['$1,234.56', 123456],
    ['1234.56', 123456],
    ['1234', 123400],
    ['MX$1,234.56', 123456],
    ['$1,234.56 MXN', 123456],
    ['1.234,56', 123456],
    ['$ 1 234,56', 123456],
    ['1 234,56 $', 123456],
    ['12,50', 1250],
    ['12,5', 1250],
    ['1,234', 123400],
    ['1,234,567.89', 123456789],
    ['1.234.567,89', 123456789],
    ['1.234', 123400],
    ['89.9', 8990],
    ['$0.50', 50],
    ['MXN 45.00', 4500],
  ])('reads %j as %i cents', (text, cents) => {
    expect(parseEventAmount(text)).toBe(cents)
  })

  it('takes numbers as pesos', () => {
    expect(parseEventAmount(45)).toBe(4500)
    expect(parseEventAmount(1234.56)).toBe(123456)
    expect(parseEventAmount(0.1 + 0.2)).toBe(30)
  })

  it.each([
    ['-$45.00'],
    ['($45.00)'],
    ['0'],
    ['$0.00'],
    ['abc'],
    [''],
    ['12.345.6'],
    ['1.2.3,4,5'],
    ['US$12.00 extra'],
  ])('rejects %j', (text) => {
    expect(parseEventAmount(text)).toBeNull()
  })

  it('rejects other types and absurd amounts', () => {
    expect(parseEventAmount(null)).toBeNull()
    expect(parseEventAmount({})).toBeNull()
    expect(parseEventAmount(Number.NaN)).toBeNull()
    expect(parseEventAmount(-5)).toBeNull()
    expect(parseEventAmount(1_000_000_000)).toBeNull()
  })
})

describe('readEvent', () => {
  it('normalizes a Wallet payment', () => {
    expect(
      readEvent(
        {
          source: 'wallet',
          occurred_at: '2027-01-10T11:30:00-06:00',
          amount: '$89.90',
          merchant: '  Cafetería   Ejemplo ',
          card: ' Tarjeta de Prueba ',
          extra: 'ignored',
        },
        NOW,
      ),
    ).toEqual({
      event: {
        source: 'wallet',
        occurredAt: '2027-01-10T17:30:00.000Z',
        amountCents: 8990,
        merchant: 'Cafetería Ejemplo',
        card: 'Tarjeta de Prueba',
        text: null,
      },
    })
  })

  it('leaves out what was not sent', () => {
    expect(readEvent({ source: 'wallet', amount: 45 }, NOW)).toEqual({
      event: {
        source: 'wallet',
        occurredAt: null,
        amountCents: 4500,
        merchant: null,
        card: null,
        text: null,
      },
    })
    expect(readEvent({ source: 'wallet', amount: 45, merchant: '  ', occurred_at: '' }, NOW)).toMatchObject({
      event: { merchant: null, occurredAt: null },
    })
  })

  it('says which field is wrong', () => {
    expect(readEvent(null, NOW)).toEqual({ error: 'El cuerpo debe ser un objeto JSON', source: null })
    expect(readEvent([1], NOW)).toMatchObject({ source: null })
    expect(readEvent({ source: 'sms', amount: 1 }, NOW)).toMatchObject({
      error: expect.stringContaining('source'),
      source: null,
    })
    expect(readEvent({ source: 'wallet' }, NOW)).toEqual({ error: 'Falta amount', source: 'wallet' })
    expect(readEvent({ source: 'wallet', amount: '-5' }, NOW)).toMatchObject({
      error: expect.stringContaining('amount'),
    })
    expect(readEvent({ source: 'wallet', amount: 5, occurred_at: 'ayer' }, NOW)).toMatchObject({
      error: expect.stringContaining('occurred_at'),
    })
    expect(
      readEvent({ source: 'wallet', amount: 5, occurred_at: '2027-01-12T18:00:00Z' }, NOW),
    ).toMatchObject({ error: 'occurred_at está en el futuro' })
  })

  it('lets a notification come with only its text', () => {
    expect(readEvent({ source: 'notification', text: 'Compra aprobada por $45.00' }, NOW)).toEqual({
      event: {
        source: 'notification',
        occurredAt: null,
        amountCents: null,
        merchant: null,
        card: null,
        text: 'Compra aprobada por $45.00',
      },
    })
  })

  it('cuts long card names and texts', () => {
    const read = readEvent(
      { source: 'notification', card: 'x'.repeat(300), text: 'y'.repeat(5000) },
      NOW,
    )
    expect('event' in read && read.event.card?.length).toBe(100)
    expect('event' in read && read.event.text?.length).toBe(2000)
  })
})
