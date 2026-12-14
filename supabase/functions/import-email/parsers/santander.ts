// Reader for Santander México notification emails.
//
// Pure TypeScript (no Deno or npm imports) so it runs both in the Edge
// Function and in Vitest. It works on the plain-text body that Gmail's
// getPlainBody() returns (HTML-only emails are converted before, see
// ../htmlToText.ts), which may have arbitrary spaces and line breaks,
// so the text is flattened to a single line before matching.
//
// Formats are documented in docs/santander-emails.md.

export interface CardPurchase {
  kind: 'credit_purchase' | 'debit_purchase'
  lastFour: string
  amountCents: number
  /** YYYY-MM-DD */
  date: string
  merchant: string
}

export interface SpeiIncome {
  kind: 'spei_in'
  lastFour: string
  amountCents: number
  date: string
  bank: string | null
  concept: string | null
  senderLastFour: string | null
}

export interface TransferOut {
  kind: 'transfer_out'
  fromLastFour: string
  toLastFour: string
  toBank: string | null
  amountCents: number
  date: string
}

export interface CardPayment {
  kind: 'card_payment'
  cardLastFour: string
  date: string
}

export type ParsedEmail = CardPurchase | SpeiIncome | TransferOut | CardPayment

/** Collapses every kind of whitespace to single spaces and drops `*` masks. */
export function flatten(text: string): string {
  return text
    .replace(/\*/g, ' ')
    .replace(/(?:[\s\u00a0\u200b\u200c\u2060\ufeff]|\u200d)+/g, ' ')
    .trim()
}

// Amount like "$1,234.50 MXN" / "$ 150.00 MXP". Some emails repeat the sign
// or the currency ("$$2,410.50 MXP MXN"), so both may appear any number of
// times. Group 1: the number.
const AMOUNT = String.raw`(?:\$\s*)+(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(?:\s*(?:MXN|MXP)\b)*`
// "terminación 1111", "terminacion: 1111", "terminación **1111" (after flatten).
const LAST_FOUR = String.raw`terminaci[oó]n\s*:?\s*(\d{4})\b`

/** "1,234.5" → 123450, without floating point math. */
export function amountToCents(text: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.replace(/,/g, ''))
  if (!match) return null
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null
}

const MONTHS: Record<string, number> = {
  enero: 1,
  febrero: 2,
  marzo: 3,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  septiembre: 9,
  setiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
}

function makeDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1) return null
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  if (day > daysInMonth) return null
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/**
 * First operation date in the text: "11/12/2026" or "05 de Diciembre del 2026".
 * In every known format the operation date is the first date that appears.
 */
export function findDate(text: string): string | null {
  const numeric = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(text)
  const long = /\b(\d{1,2})\s+de\s+([a-z]+)\s+(?:del?\s+)?(\d{4})\b/iu.exec(text)

  const candidates: { index: number; date: string | null }[] = []
  if (numeric) {
    candidates.push({
      index: numeric.index,
      date: makeDate(Number(numeric[3]), Number(numeric[2]), Number(numeric[1])),
    })
  }
  if (long) {
    const month = MONTHS[long[2].toLowerCase()]
    if (month) {
      candidates.push({
        index: long.index,
        date: makeDate(Number(long[3]), month, Number(long[1])),
      })
    }
  }
  candidates.sort((a, b) => a.index - b.index)
  return candidates.find((c) => c.date !== null)?.date ?? null
}

function clean(value: string | undefined): string | null {
  const text = value?.replace(/\s+/g, ' ').trim().replace(/[.,;:]+$/, '').trim()
  return text ? text : null
}

/** Text of a "Label: value" field, up to the next known label or sentence. */
function field(text: string, label: string, nextLabels: string[]): string | null {
  const next = nextLabels.join('|')
  const re = new RegExp(String.raw`${label}\s*:\s*(.+?)\s*(?=${next}|$)`, 'iu')
  return clean(re.exec(text)?.[1])
}

function parseCardPurchase(text: string): CardPurchase | null {
  const re = new RegExp(
    String.raw`compra en el comercio\s+(.+?)\s+con tu tarjeta de\s+(TDC|d[eé]bito)\s+${LAST_FOUR}\s*,?\s*por un monto de\s*${AMOUNT}`,
    'iu',
  )
  const match = re.exec(text)
  if (!match) return null
  const merchant = clean(match[1])
  const amountCents = amountToCents(match[4])
  const date = findDate(text.slice(match.index))
  if (!merchant || amountCents === null || !date) return null
  return {
    kind: /^tdc$/i.test(match[2]) ? 'credit_purchase' : 'debit_purchase',
    lastFour: match[3],
    amountCents,
    date,
    merchant,
  }
}

function parseSpeiIncome(text: string): SpeiIncome | null {
  const re = new RegExp(
    String.raw`recibiste v[ií]a SPEI un abono por\s*${AMOUNT}\s*a tu cuenta\s+${LAST_FOUR}`,
    'iu',
  )
  const match = re.exec(text)
  if (!match) return null
  const amountCents = amountToCents(match[1])
  const date = findDate(text.slice(match.index))
  if (amountCents === null || !date) return null

  const labels = [
    'Fecha\\s*:',
    'Hora\\s*:',
    'Banco emisor\\s*:',
    'Cuenta origen\\s*:',
    'Clave de rastreo\\s*:',
    'Concepto de pago\\s*:',
    'El dep[oó]sito',
    'Atentamente',
  ]
  const senderAccount = field(text, 'Cuenta origen', labels)
  const senderDigits = senderAccount?.replace(/\D/g, '') ?? ''
  return {
    kind: 'spei_in',
    lastFour: match[2],
    amountCents,
    date,
    bank: field(text, 'Banco emisor', labels),
    concept: field(text, 'Concepto de pago', labels),
    senderLastFour: senderDigits.length >= 4 ? senderDigits.slice(-4) : null,
  }
}

function parseTransferOut(text: string): TransferOut | null {
  const re = new RegExp(
    String.raw`realizaste una transferencia de tu cuenta\s+${LAST_FOUR}\s*a la cuenta\s+${LAST_FOUR}(?:\s+en\s+(.+?))?\s*\.?\s*(?=Detalles? de la operaci[oó]n|Importe\s*:)`,
    'iu',
  )
  const match = re.exec(text)
  if (!match) return null
  const amount = new RegExp(String.raw`Importe\s*:\s*${AMOUNT}`, 'iu').exec(text)
  const amountCents = amount ? amountToCents(amount[1]) : null
  const date = findDate(text.slice(match.index))
  if (amountCents === null || !date) return null
  return {
    kind: 'transfer_out',
    fromLastFour: match[1],
    toLastFour: match[2],
    toBank: clean(match[3]),
    amountCents,
    date,
  }
}

function parseCardPayment(subject: string, text: string): CardPayment | null {
  const re = new RegExp(
    String.raw`solicitud para pagar su tarjeta de cr[eé]dito con\s+${LAST_FOUR}`,
    'iu',
  )
  const match = re.exec(text)
  const subjectMatches = /pago de tarjeta de cr[eé]dito propia/iu.test(subject)
  if (!match && !subjectMatches) return null
  const card = match ?? new RegExp(LAST_FOUR, 'iu').exec(text)
  const date = findDate(text.slice(card?.index ?? 0))
  if (!card || !date) return null
  return { kind: 'card_payment', cardLastFour: card[1], date }
}

/** Reads a Santander notification. Returns null if the format is unknown. */
export function parseSantander(subject: string, body: string): ParsedEmail | null {
  const text = flatten(body)
  const flatSubject = flatten(subject)
  return (
    parseCardPayment(flatSubject, text) ??
    parseSpeiIncome(text) ??
    parseTransferOut(text) ??
    parseCardPurchase(text)
  )
}
