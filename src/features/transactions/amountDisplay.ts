import { parseAmountToCents } from '../../lib/money'

/**
 * The gray part shown after a typed amount, so it always reads as pesos and
 * cents: "185" → ".00", "185.5" → "0", "" → "0.00". Commas follow
 * parseAmountToCents: "12,5" is a decimal comma, "1,234" a thousands one.
 * Nothing is added to text that is not an amount.
 */
export function amountGhost(typed: string): string {
  const value = typed.trim()
  if (value === '') return '0.00'
  if (parseAmountToCents(value) === null) return ''
  const dot = /\.(\d*)$/.exec(value)
  if (dot) return dot[1].length >= 2 ? '' : '0'.repeat(2 - dot[1].length)
  const comma = /,(\d{0,2})$/.exec(value)
  if (comma) return '0'.repeat(2 - comma[1].length)
  return '.00'
}
