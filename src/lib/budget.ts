// Budget and chart calculations. Pure functions over integer cents.
//
// Inputs come from the `monthly_totals` view, which already keeps only
// confirmed incomes and expenses: transfers (like paying the credit card)
// never count, and card purchases count on the day they were made. Months are
// budget months (incomes at the end of a month may count for the next one).
// Refunds are not income: they are subtracted from spending, and from the
// covered category when they name one.

import { addMonths, daysLeftInMonth, monthOf } from './dates'

/**
 * One row of `monthly_totals`, with `month` as the budget month "YYYY-MM".
 * For refunds, `categoryId` is the covered expense category (or null).
 */
export interface MonthlyTotal {
  month: string
  type: 'expense' | 'income' | 'refund'
  accountId: string
  categoryId: string | null
  totalCents: number
}

export interface IncomeSource {
  name: string
  amountCents: number
}

export interface CategoryLimit {
  categoryId: string
  limitCents: number
}

/** A month's stored budget configuration. */
export interface BudgetConfig {
  month: string
  savingsPct: number
  sources: IncomeSource[]
  limits: CategoryLimit[]
}

export interface BudgetPlan {
  plannedIncomeCents: number
  savingsGoalCents: number
  budgetCents: number
}

/** Planned income, savings goal and budget (= planned − savings). */
export function budgetPlan(sources: IncomeSource[], savingsPct: number): BudgetPlan {
  const plannedIncomeCents = sources.reduce((sum, s) => sum + s.amountCents, 0)
  const savingsGoalCents = Math.round((plannedIncomeCents * savingsPct) / 100)
  return {
    plannedIncomeCents,
    savingsGoalCents,
    budgetCents: plannedIncomeCents - savingsGoalCents,
  }
}

export type BudgetLevel = 'ok' | 'warning' | 'over'

/** Warning from 80 % of the limit, over from 100 %. */
export function budgetLevel(spentCents: number, limitCents: number): BudgetLevel {
  if (limitCents <= 0) return spentCents > 0 ? 'over' : 'ok'
  // Integer comparison avoids floating point at the exact thresholds.
  if (spentCents * 100 >= limitCents * 100) return 'over'
  if (spentCents * 100 >= limitCents * 80) return 'warning'
  return 'ok'
}

/** Spent / limit as a whole percentage (may pass 100). */
export function percentUsed(spentCents: number, limitCents: number): number {
  if (limitCents <= 0) return spentCents > 0 ? 100 : 0
  return Math.floor((spentCents * 100) / limitCents)
}

export interface Remaining {
  /** Budget left; negative when overspent. */
  remainingCents: number
  /** Days left in the month counting today. */
  daysLeft: number
  /** What can be spent per day from today on; 0 when nothing is left. */
  perDayCents: number
}

export function remaining(budgetCents: number, spentCents: number, today: string): Remaining {
  const remainingCents = budgetCents - spentCents
  const daysLeft = daysLeftInMonth(today)
  const perDayCents = remainingCents > 0 ? Math.floor(remainingCents / daysLeft) : 0
  return { remainingCents, daysLeft, perDayCents }
}

export interface MonthSums {
  /** Income without refunds. */
  incomeCents: number
  /** Net spending: expenses minus refunds. */
  expenseCents: number
  /** Refunds already subtracted from expenseCents. */
  refundCents: number
}

/** Income and net spending of one month, optionally of a single account. */
export function monthSums(totals: MonthlyTotal[], month: string, accountId?: string): MonthSums {
  let incomeCents = 0
  let grossExpenseCents = 0
  let refundCents = 0
  for (const t of totals) {
    if (t.month !== month) continue
    if (accountId && t.accountId !== accountId) continue
    if (t.type === 'income') incomeCents += t.totalCents
    else if (t.type === 'expense') grossExpenseCents += t.totalCents
    else refundCents += t.totalCents
  }
  return { incomeCents, expenseCents: grossExpenseCents - refundCents, refundCents }
}

/** Net spending of a month per category: expenses minus the refunds that cover it. */
export function spentByCategory(totals: MonthlyTotal[], month: string): Map<string, number> {
  const result = new Map<string, number>()
  for (const t of totals) {
    if (t.month !== month || t.type === 'income' || !t.categoryId) continue
    const sign = t.type === 'expense' ? 1 : -1
    result.set(t.categoryId, (result.get(t.categoryId) ?? 0) + sign * t.totalCents)
  }
  return result
}

/** Refunds of a month that do not name a covered category. */
export function uncategorizedRefunds(
  totals: MonthlyTotal[],
  month: string,
  accountId?: string,
): number {
  let cents = 0
  for (const t of totals) {
    if (t.month !== month || t.type !== 'refund' || t.categoryId) continue
    if (accountId && t.accountId !== accountId) continue
    cents += t.totalCents
  }
  return cents
}

export interface CategorySpending {
  categoryId: string
  cents: number
}

/**
 * Net spending of a month per category, largest first, optionally of one
 * account. Categories fully covered by refunds (≤ 0) are left out.
 */
export function spendingByCategory(
  totals: MonthlyTotal[],
  month: string,
  accountId?: string,
): CategorySpending[] {
  const filtered = accountId ? totals.filter((t) => t.accountId === accountId) : totals
  return [...spentByCategory(filtered, month)]
    .filter(([, cents]) => cents > 0)
    .map(([categoryId, cents]) => ({ categoryId, cents }))
    .sort((a, b) => b.cents - a.cents)
}

export interface TrendPoint extends MonthSums {
  month: string
}

/** Income and expenses of the `count` months ending at `endMonth`, oldest first. */
export function trend(
  totals: MonthlyTotal[],
  endMonth: string,
  count: number,
  accountId?: string,
): TrendPoint[] {
  const points: TrendPoint[] = []
  for (let i = count - 1; i >= 0; i--) {
    const month = addMonths(endMonth, -i)
    points.push({ month, ...monthSums(totals, month, accountId) })
  }
  return points
}

export interface YearRow {
  month: string
  incomeCents: number
  expenseCents: number
  savingsCents: number
  /** null when the month has no budget configuration. */
  goalCents: number | null
  inProgress: boolean
}

export interface YearOverview {
  rows: YearRow[]
  /** Sums over months with a configuration only, to compare like with like. */
  totalSavingsCents: number
  totalGoalCents: number
}

/** Actual savings against the goal, January through the current month. */
export function yearOverview(
  totals: MonthlyTotal[],
  configs: BudgetConfig[],
  year: number,
  today: string,
): YearOverview {
  const currentMonth = monthOf(today)
  const configsByMonth = new Map(configs.map((c) => [c.month, c]))
  const rows: YearRow[] = []
  let totalSavingsCents = 0
  let totalGoalCents = 0

  for (let m = 1; m <= 12; m++) {
    const month = `${year}-${String(m).padStart(2, '0')}`
    if (month > currentMonth) break
    const sums = monthSums(totals, month)
    const config = configsByMonth.get(month)
    const goalCents = config ? budgetPlan(config.sources, config.savingsPct).savingsGoalCents : null
    const savingsCents = sums.incomeCents - sums.expenseCents
    rows.push({ month, ...sums, savingsCents, goalCents, inProgress: month === currentMonth })
    if (goalCents !== null) {
      totalSavingsCents += savingsCents
      totalGoalCents += goalCents
    }
  }
  return { rows, totalSavingsCents, totalGoalCents }
}
