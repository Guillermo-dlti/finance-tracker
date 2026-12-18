// Dates are handled as local calendar dates in "YYYY-MM-DD" strings, which is
// how Postgres `date` columns come back. Never use toISOString() for "today":
// it returns the UTC date, which is already tomorrow at night in Mexico.

const pad = (n: number) => String(n).padStart(2, '0')

export function toDateString(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function todayLocal(now: Date = new Date()): string {
  return toDateString(now)
}

/** "YYYY-MM" of a local date. */
export function monthOf(date: string): string {
  return date.slice(0, 7)
}

export function currentMonth(now: Date = new Date()): string {
  return monthOf(todayLocal(now))
}

/** Days in a month (`month1` is 1–12). */
export function daysInMonth(year: number, month1: number): number {
  return new Date(year, month1, 0).getDate()
}

function makeDate(year: number, month1: number, day: number): string {
  // Normalises month overflow (e.g. month 13 → January next year).
  const d = new Date(year, month1 - 1, 1)
  const y = d.getFullYear()
  const m = d.getMonth() + 1
  return `${y}-${pad(m)}-${pad(Math.min(day, daysInMonth(y, m)))}`
}

/** First and last day of a "YYYY-MM" month, inclusive. */
export function monthRange(month: string): { start: string; end: string } {
  const [y, m] = month.split('-').map(Number)
  return { start: makeDate(y, m, 1), end: makeDate(y, m, daysInMonth(y, m)) }
}

/** Shifts a "YYYY-MM" month by `n` months (negative goes back). */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  return monthOf(makeDate(y, m + n, 1))
}

/** Days left in the month of `today`, counting today itself. */
export function daysLeftInMonth(today: string): number {
  const [y, m, d] = today.split('-').map(Number)
  return daysInMonth(y, m) - d + 1
}

/**
 * Budget month ("YYYY-MM") a transaction counts towards when none was chosen.
 * Mirrors public.effective_budget_month: incomes in the last 5 days of a
 * month count for the next one (the salary arrives on the last business day);
 * refunds and expenses count on their date.
 */
export function autoBudgetMonth(date: string, type: 'expense' | 'income' | 'transfer', isRefund: boolean): string {
  const month = monthOf(date)
  if (type === 'income' && !isRefund && daysLeftInMonth(date) <= 5) return addMonths(month, 1)
  return month
}

/** The two budget months an income can be assigned to: [month, next] or, for refunds, [previous, month]. */
export function budgetMonthOptions(date: string, isRefund: boolean): [string, string] {
  const month = monthOf(date)
  return isRefund ? [addMonths(month, -1), month] : [month, addMonths(month, 1)]
}

export interface Period {
  start: string
  end: string
}

/**
 * Credit card billing period that contains `today`. With statement day 4 the
 * period runs from the 5th to the 4th of the next month (both inclusive).
 * Statement days past the end of a short month close on its last day.
 */
export function creditPeriod(today: string, statementDay: number): Period {
  const [y, m, d] = today.split('-').map(Number)
  const closeThisMonth = Math.min(statementDay, daysInMonth(y, m))
  // Month (1-based, may overflow) in which the current period closes.
  const closeMonth = d <= closeThisMonth ? m : m + 1
  return periodClosingIn(y, closeMonth, statementDay)
}

/** The billing period right before the current one (the last closed statement). */
export function previousCreditPeriod(today: string, statementDay: number): Period {
  const current = creditPeriod(today, statementDay)
  const [y, m] = current.end.split('-').map(Number)
  return periodClosingIn(y, m - 1, statementDay)
}

function periodClosingIn(year: number, month1: number, statementDay: number): Period {
  const end = makeDate(year, month1, statementDay)
  const prevEnd = makeDate(year, month1 - 1, statementDay)
  return { start: addDays(prevEnd, 1), end }
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return toDateString(new Date(y, m - 1, d + days))
}

const shortFormatter = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' })
const weekdayFormatter = new Intl.DateTimeFormat('es-MX', { weekday: 'long' })
const monthFormatter = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric' })

function parseLocal(date: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** "5 nov" */
export function formatShortDate(date: string): string {
  return shortFormatter.format(parseLocal(date)).replace('.', '')
}

/** "Hoy", "Ayer" or "Jueves 10 dic" */
export function formatDayHeading(date: string, today: string = todayLocal()): string {
  if (date === today) return 'Hoy'
  if (date === addDays(today, -1)) return 'Ayer'
  const weekday = weekdayFormatter.format(parseLocal(date))
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${formatShortDate(date)}`
}

/** "diciembre de 2026" → "Diciembre de 2026" */
export function formatMonth(month: string): string {
  const text = monthFormatter.format(parseLocal(`${month}-01`))
  return text.charAt(0).toUpperCase() + text.slice(1)
}
