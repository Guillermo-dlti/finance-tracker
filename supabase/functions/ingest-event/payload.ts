// The JSON an iPhone Shortcut sends to ingest-event, checked and normalized.
//
// { source: "wallet" | "notification", occurred_at?, amount, merchant?, card?, text? }
//
// Pure functions: no database access, so they are tested with Vitest.

import { parseAmountToCents } from '../_shared/money.ts'
import { normalizeText } from '../_shared/text.ts'

export const EVENT_SOURCES = ['wallet', 'notification'] as const
export type EventSource = (typeof EVENT_SOURCES)[number]

export interface IngestEvent {
  source: EventSource
  /** ISO instant, or null when the shortcut did not send one. */
  occurredAt: string | null
  /** Positive cents; null only when a notification did not send an amount. */
  amountCents: number | null
  merchant: string | null
  card: string | null
  text: string | null
}

export type ReadResult = { event: IngestEvent } | { error: string; source: EventSource | null }

/** Largest amount the app takes: 9 whole digits, as the keypad. */
const MAX_CENTS = 99_999_999_999
const MAX_CARD = 100
const MAX_TEXT = 2000
/** A Shortcut's clock may be a little ahead; more than this is a mistake. */
const MAX_FUTURE_MS = 24 * 60 * 60 * 1000

/**
 * Amount in cents from a number (pesos) or a text as iOS formats currency:
 * "$1,234.56", "1234.56", "MX$1,234.56", "1,234.56 MXN", "1.234,56",
 * "12,50", "$ 1 234,56". Only positive amounts; null if it cannot be read.
 */
export function parseEventAmount(value: unknown): number | null {
  let cents: number | null = null
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null
    cents = Math.round(value * 100)
  } else if (typeof value === 'string') {
    cents = parseAmountText(value)
  }
  if (cents === null || !Number.isSafeInteger(cents) || cents <= 0 || cents > MAX_CENTS) return null
  return cents
}

function parseAmountText(input: string): number | null {
  let s = input
    .replace(/m\.?\s?n\.?|mxn|mxp|mx|pesos?/gi, '')
    .replace(/[$\s\u00a0\u202f'+]/g, '')
  if (!/^[\d.,]+$/.test(s)) return null // a sign, letters, parentheses…

  const count = (c: string) => s.split(c).length - 1
  const dots = count('.')
  const commas = count(',')
  let thousands: string | null = null
  let decimal: string | null = null
  if (dots && commas) {
    // Both: the last one is the decimal separator.
    decimal = s.lastIndexOf('.') > s.lastIndexOf(',') ? '.' : ','
    thousands = decimal === '.' ? ',' : '.'
  } else if (commas) {
    // "12,50" is a decimal comma; "1,234" and "1,234,567" are thousands.
    if (commas === 1 && /,\d{1,2}$/.test(s)) decimal = ','
    else thousands = ','
  } else if (dots) {
    // "1.234.567" and "1.234" are thousands (currency always has 2 decimals).
    if (dots === 1 && !/^\d{1,3}\.\d{3}$/.test(s)) decimal = '.'
    else thousands = '.'
  }

  const parts = decimal ? s.split(decimal) : [s]
  if (parts.length > 2) return null
  let [whole, fraction = ''] = parts
  if (thousands && fraction.includes(thousands)) return null
  if (thousands && whole.includes(thousands)) {
    // Groups of three: "1,234,567", never "12,34" or "1,2345".
    const sep = thousands === '.' ? '\\.' : ','
    if (!new RegExp(`^\\d{1,3}(${sep}\\d{3})+$`).test(whole)) return null
    whole = whole.split(thousands).join('')
  }
  if (!/^\d+$/.test(whole) || !/^\d{0,2}$/.test(fraction)) return null
  return parseAmountToCents(fraction ? `${whole}.${fraction}` : whole)
}

/** Trimmed text with single spaces, cut to `max`; null when empty or not text. */
function optionalText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  const text = value.replace(/\s+/g, ' ').trim().slice(0, max)
  return text || null
}

/** Checks the JSON and normalizes it; says which field is wrong otherwise. */
export function readEvent(data: unknown, now: Date = new Date()): ReadResult {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { error: 'El cuerpo debe ser un objeto JSON', source: null }
  }
  const body = data as Record<string, unknown>

  const source = EVENT_SOURCES.find((s) => s === body.source) ?? null
  if (!source) return { error: 'source debe ser "wallet" o "notification"', source: null }

  let occurredAt: string | null = null
  if (body.occurred_at !== undefined && body.occurred_at !== null && body.occurred_at !== '') {
    const time = typeof body.occurred_at === 'string' ? Date.parse(body.occurred_at) : NaN
    if (Number.isNaN(time)) {
      return { error: 'occurred_at debe ser una fecha ISO 8601', source }
    }
    if (time - now.getTime() > MAX_FUTURE_MS) {
      return { error: 'occurred_at está en el futuro', source }
    }
    occurredAt = new Date(time).toISOString()
  }

  const hasAmount = body.amount !== undefined && body.amount !== null && body.amount !== ''
  const amountCents = hasAmount ? parseEventAmount(body.amount) : null
  if (hasAmount && amountCents === null) {
    return { error: 'amount no es un monto válido mayor a cero', source }
  }
  if (amountCents === null && source === 'wallet') {
    return { error: 'Falta amount', source }
  }

  const merchant = typeof body.merchant === 'string' ? normalizeText(body.merchant) || null : null

  return {
    event: {
      source,
      occurredAt,
      amountCents,
      merchant,
      card: optionalText(body.card, MAX_CARD),
      text: optionalText(body.text, MAX_TEXT),
    },
  }
}
