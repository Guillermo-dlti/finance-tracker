import { describe, expect, it } from 'vitest'
import {
  centsToInput,
  formatCents,
  formatWholeCents,
  parseAmountToCents,
  parseSignedAmountToCents,
} from './money'

describe('parseAmountToCents', () => {
  it.each([
    ['0', 0],
    ['12', 1200],
    ['12.5', 1250],
    ['12.50', 1250],
    ['12.05', 1205],
    ['1,234.56', 123456],
    ['$1,234.56', 123456],
    [' 99.9 ', 9990],
    ['12.', 1200],
    ['12,5', 1250],
    ['12,50', 1250],
    ['1,234', 123400],
    ['1,234,567.89', 123456789],
  ])('parses %j as %i cents', (input, expected) => {
    expect(parseAmountToCents(input)).toBe(expected)
  })

  it.each(['', 'abc', '12.345', '-5', '1.2.3', '.', '$'])('rejects %j', (input) => {
    expect(parseAmountToCents(input)).toBeNull()
  })

  it('does not use floating point (0.1 + 0.2 style errors)', () => {
    expect(parseAmountToCents('0.29')).toBe(29)
    expect(parseAmountToCents('1.15')).toBe(115)
    expect(parseAmountToCents('4.35')).toBe(435)
  })
})

describe('parseSignedAmountToCents', () => {
  it('accepts negative values', () => {
    expect(parseSignedAmountToCents('-150.25')).toBe(-15025)
    expect(parseSignedAmountToCents('150.25')).toBe(15025)
    expect(parseSignedAmountToCents('-x')).toBeNull()
  })
})

describe('formatCents / centsToInput', () => {
  it('formats MXN', () => {
    expect(formatCents(123456)).toBe('$1,234.56')
    expect(formatCents(5)).toBe('$0.05')
  })

  it('formats whole pesos, rounded', () => {
    expect(formatWholeCents(123456)).toBe('$1,235')
    expect(formatWholeCents(123449)).toBe('$1,234')
    expect(formatWholeCents(0)).toBe('$0')
    expect(formatWholeCents(-40)).toBe('$0')
  })

  it('round-trips through the input format', () => {
    for (const cents of [0, 5, 1250, 123456, -4321]) {
      expect(parseSignedAmountToCents(centsToInput(cents))).toBe(cents)
    }
  })
})
