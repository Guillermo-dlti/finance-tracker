import { autoBudgetMonth, budgetMonthOptions, monthOf } from '../../lib/dates'

const monthName = new Intl.DateTimeFormat('es-MX', { month: 'long' })

/** "2027-01" → "enero" */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return monthName.format(new Date(y, m - 1, 1))
}

/**
 * Value to store in transactions.budget_month for an income: null (automatic)
 * when the choice is the automatic month or no longer one of the options
 * (e.g. the date changed), otherwise the first day of the chosen month.
 */
export function resolveBudgetMonth(
  date: string,
  isRefund: boolean,
  chosen: string | null,
): string | null {
  if (!chosen) return null
  if (!budgetMonthOptions(date, isRefund).includes(chosen)) return null
  if (chosen === autoBudgetMonth(date, 'income', isRefund)) return null
  return `${chosen}-01`
}

/** budget_month from the database ("YYYY-MM-DD") → "YYYY-MM" for the picker. */
export function budgetMonthFromDb(value: string | null | undefined): string | null {
  return value ? monthOf(value) : null
}
