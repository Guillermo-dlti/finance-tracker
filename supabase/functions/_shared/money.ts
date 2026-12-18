const formatter = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** Formats integer cents as MXN, e.g. 123456 → "$1,234.56". */
export function formatCents(cents: number): string {
  return formatter.format(cents / 100)
}

const wholeFormatter = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})

/** Formats integer cents as whole pesos, rounded, e.g. 123456 → "$1,235". */
export function formatWholeCents(cents: number): string {
  // `|| 0` turns −0 into 0, so −$0.40 shows as "$0".
  return wholeFormatter.format(Math.round(cents / 100) || 0)
}

/**
 * Parses a user-typed amount into integer cents without floating point math.
 * Accepts "1234", "1,234.5", "$1,234.56", " 12.3 ". Returns null if invalid.
 */
export function parseAmountToCents(input: string): number | null {
  let cleaned = input.replace(/[\s$]/g, '')
  // A keyboard with a comma decimal separator: "12,5" / "12,50" mean 12.50,
  // while "1,234" (three digits after the comma) is a thousands separator.
  if (!cleaned.includes('.') && /^\d+,\d{1,2}$/.test(cleaned)) {
    cleaned = cleaned.replace(',', '.')
  }
  cleaned = cleaned.replace(/,/g, '')
  const match = /^(\d+)(?:\.(\d{0,2}))?$/.exec(cleaned)
  if (!match) return null
  const pesos = Number(match[1])
  const cents = Number((match[2] ?? '').padEnd(2, '0'))
  const total = pesos * 100 + cents
  return Number.isSafeInteger(total) ? total : null
}

/** Cents → plain editable string, e.g. 123450 → "1234.50". */
export function centsToInput(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  const abs = Math.abs(cents)
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`
}

/** Like parseAmountToCents but allows a leading minus sign (initial balances). */
export function parseSignedAmountToCents(input: string): number | null {
  const trimmed = input.trim()
  if (trimmed.startsWith('-')) {
    const value = parseAmountToCents(trimmed.slice(1))
    return value === null ? null : -value
  }
  return parseAmountToCents(trimmed)
}
