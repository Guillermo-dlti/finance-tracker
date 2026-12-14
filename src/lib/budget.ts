// Budget and chart calculations. Pure functions over integer cents.
//
// Inputs come from the `monthly_totals` view, which already keeps only
// confirmed incomes and expenses: transfers (like paying the credit card)
// never count, and card purchases count on the day they were made. Months are
// budget months (incomes at the end of a month may count for the next one).
// Refunds are not income. Three terms are used everywhere:
//   Gastaste (spent): gross spending
//   Te reembolsaron (refunds): refunds of the month, split into the expense
//     categories they pay back or unassigned
//   Te costó (cost): spent − refunds, in total and per category

import { addMonths, daysLeftInMonth, monthOf } from './dates'

/**
 * One row of `monthly_totals`, with `month` as the budget month "YYYY-MM".
 * For refunds, `categoryId` is the expense category the refund was split
 * into, or null for the part that was not split ("Sin asignar").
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
  /** "Gastaste": gross spending, before refunds. */
  spentCents: number
  /** "Te reembolsaron": refunds of the month. */
  refundCents: number
  /** "Te costó": spentCents − refundCents. */
  costCents: number
}

/** Income, spending, refunds and cost of one month, optionally of a single account. */
export function monthSums(totals: MonthlyTotal[], month: string, accountId?: string): MonthSums {
  let incomeCents = 0
  let spentCents = 0
  let refundCents = 0
  for (const t of totals) {
    if (t.month !== month) continue
    if (accountId && t.accountId !== accountId) continue
    if (t.type === 'income') incomeCents += t.totalCents
    else if (t.type === 'expense') spentCents += t.totalCents
    else refundCents += t.totalCents
  }
  return { incomeCents, spentCents, refundCents, costCents: spentCents - refundCents }
}

export interface CategoryCost {
  categoryId: string
  /** Gastaste in this category. */
  spentCents: number
  /** Refunds split into this category. */
  refundedCents: number
  /** Te costó: spent − refunded. Negative if refunds came before the expense. */
  costCents: number
}

export interface CategoryCosts {
  /** Every category with spending or refunds, largest cost first. */
  categories: CategoryCost[]
  /** Refunds not split into any category ("Sin asignar"). */
  unassignedRefundCents: number
}

/** Spending, refunds and cost per category of one month, optionally of one account. */
export function categoryCosts(
  totals: MonthlyTotal[],
  month: string,
  accountId?: string,
): CategoryCosts {
  const byId = new Map<string, CategoryCost>()
  let unassignedRefundCents = 0
  for (const t of totals) {
    if (t.month !== month || t.type === 'income') continue
    if (accountId && t.accountId !== accountId) continue
    if (!t.categoryId) {
      if (t.type === 'refund') unassignedRefundCents += t.totalCents
      continue
    }
    let row = byId.get(t.categoryId)
    if (!row) {
      row = { categoryId: t.categoryId, spentCents: 0, refundedCents: 0, costCents: 0 }
      byId.set(t.categoryId, row)
    }
    if (t.type === 'expense') row.spentCents += t.totalCents
    else row.refundedCents += t.totalCents
    row.costCents = row.spentCents - row.refundedCents
  }
  const categories = [...byId.values()].sort(
    (a, b) => b.costCents - a.costCents || b.spentCents - a.spentCents,
  )
  return { categories, unassignedRefundCents }
}

/** Te costó per category, for limits and fixed categories. */
export function costMap(costs: CategoryCosts): Map<string, number> {
  return new Map(costs.categories.map((c) => [c.categoryId, c.costCents]))
}

export interface FixedItem {
  categoryId: string
  /** Planned monthly amount (the month's limit of the category); 0 if none. */
  plannedCents: number
  costCents: number
  /** What the budget sets aside: max(planned, cost). */
  reservedCents: number
  /** Planned but not paid yet: max(0, planned − cost). */
  pendingCents: number
}

export interface FixedSummary {
  items: FixedItem[]
  /** Fijos: sum of what is set aside. */
  totalCents: number
  /** Fijos por pagar. */
  pendingCents: number
}

/**
 * Fixed categories of the month: each sets aside the larger of its planned
 * amount and what it already cost, so "Libre para lo demás" is real from day 1.
 */
export function fixedCosts(
  fixedCategoryIds: string[],
  limits: CategoryLimit[],
  costs: Map<string, number>,
): FixedSummary {
  const planned = new Map(limits.map((l) => [l.categoryId, l.limitCents]))
  const items = fixedCategoryIds.map((categoryId) => {
    const plannedCents = planned.get(categoryId) ?? 0
    const costCents = costs.get(categoryId) ?? 0
    return {
      categoryId,
      plannedCents,
      costCents,
      reservedCents: Math.max(plannedCents, costCents),
      pendingCents: Math.max(0, plannedCents - costCents),
    }
  })
  return {
    items,
    totalCents: items.reduce((sum, i) => sum + i.reservedCents, 0),
    pendingCents: items.reduce((sum, i) => sum + i.pendingCents, 0),
  }
}

export interface BudgetTicket extends BudgetPlan, MonthSums {
  savingsPct: number
  fixed: FixedSummary
  /** Libre para lo demás: budget − fixed. */
  freeCents: number
  /** Te pasaste: cost − budget when positive, else 0. */
  overCents: number
  /** Te quedan: budget − cost − fixed still to pay. Negative if it does not reach. */
  leftCents: number
  daysLeft: number
  /** leftCents spread over the days left (counting today); 0 when nothing is left. */
  perDayCents: number
  /** Ahorraste: real income − cost. */
  savedCents: number
  /** Warning level of cost plus fixed still to pay against the budget. */
  level: BudgetLevel
}

/** Every line of the Budget screen for one month, so the screen only draws. */
export function budgetTicket(
  config: BudgetConfig,
  totals: MonthlyTotal[],
  month: string,
  fixedCategoryIds: string[],
  today: string,
): BudgetTicket {
  const plan = budgetPlan(config.sources, config.savingsPct)
  const sums = monthSums(totals, month)
  const fixed = fixedCosts(fixedCategoryIds, config.limits, costMap(categoryCosts(totals, month)))
  const committed = sums.costCents + fixed.pendingCents
  const left = remaining(plan.budgetCents, committed, today)
  return {
    ...plan,
    ...sums,
    savingsPct: config.savingsPct,
    fixed,
    freeCents: plan.budgetCents - fixed.totalCents,
    overCents: Math.max(0, sums.costCents - plan.budgetCents),
    leftCents: left.remainingCents,
    daysLeft: left.daysLeft,
    perDayCents: left.perDayCents,
    savedCents: sums.incomeCents - sums.costCents,
    level: budgetLevel(committed, plan.budgetCents),
  }
}

export type SegmentKind = 'category' | 'others' | 'pending' | 'left'

export interface BarSegment {
  key: string
  kind: SegmentKind
  /** Category segments: the category; others: the categories grouped. */
  categoryIds: string[]
  /** Start and size on the bar scale, in cents. */
  startCents: number
  cents: number
}

export interface StackedBar {
  /** Category costs, then fixed still to pay, then what is left. */
  segments: BarSegment[]
  /**
   * Refunds that lower the total without a category ("Sin asignar", plus
   * categories refunded beyond their spending), drawn over the end of the
   * category segments. Null when there are none.
   */
  refundOverlay: { startCents: number; cents: number } | null
  /** Where the budget ends; the bar is longer only when it is passed. */
  budgetCents: number
  /** Total length of the bar, in cents. */
  scaleCents: number
  /** Past the budget, counting fixed still to pay; 0 when it fits. */
  overCents: number
}

/**
 * Segments of the stacked budget bar: one per category by what it cost
 * (largest first), with categories below `minShare` of the bar grouped as
 * "others", then fixed still to pay, then what is left of the budget.
 */
export function stackedBar(
  costs: CategoryCosts,
  budgetCents: number,
  pendingFixedCents: number,
  minShare = 0.03,
): StackedBar {
  const positive = costs.categories.filter((c) => c.costCents > 0)
  const negative = costs.categories.reduce((sum, c) => sum + Math.min(0, c.costCents), 0)
  const categoriesCents = positive.reduce((sum, c) => sum + c.costCents, 0)
  const refundCents = costs.unassignedRefundCents - negative
  const costCents = categoriesCents - refundCents
  const committed = Math.max(0, costCents) + pendingFixedCents
  const scaleCents = Math.max(budgetCents, categoriesCents, committed, 1)

  const big = positive.filter((c) => c.costCents >= scaleCents * minShare)
  const small = positive.filter((c) => c.costCents < scaleCents * minShare)
  // A single small category keeps its own segment: grouping one is pointless.
  const shown = small.length > 1 ? big : positive

  const segments: BarSegment[] = []
  let cursor = 0
  for (const c of shown) {
    segments.push({
      key: c.categoryId,
      kind: 'category',
      categoryIds: [c.categoryId],
      startCents: cursor,
      cents: c.costCents,
    })
    cursor += c.costCents
  }
  if (small.length > 1) {
    const cents = small.reduce((sum, c) => sum + c.costCents, 0)
    segments.push({
      key: 'others',
      kind: 'others',
      categoryIds: small.map((c) => c.categoryId),
      startCents: cursor,
      cents,
    })
    cursor += cents
  }

  const refundOverlay =
    refundCents > 0
      ? { startCents: Math.max(0, cursor - refundCents), cents: Math.min(refundCents, cursor) }
      : null
  cursor = Math.max(0, costCents)

  if (pendingFixedCents > 0) {
    segments.push({
      key: 'pending',
      kind: 'pending',
      categoryIds: [],
      startCents: cursor,
      cents: pendingFixedCents,
    })
    cursor += pendingFixedCents
  }
  if (cursor < budgetCents) {
    segments.push({
      key: 'left',
      kind: 'left',
      categoryIds: [],
      startCents: cursor,
      cents: budgetCents - cursor,
    })
  }

  return {
    segments,
    refundOverlay,
    budgetCents,
    scaleCents,
    overCents: Math.max(0, committed - budgetCents),
  }
}

export interface TrendPoint extends MonthSums {
  month: string
}

/** Income, spending, refunds and cost of the `count` months ending at `endMonth`, oldest first. */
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

export interface YearRow extends MonthSums {
  month: string
  /** Ahorraste: income − cost. */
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
    const savingsCents = sums.incomeCents - sums.costCents
    rows.push({ month, ...sums, savingsCents, goalCents, inProgress: month === currentMonth })
    if (goalCents !== null) {
      totalSavingsCents += savingsCents
      totalGoalCents += goalCents
    }
  }
  return { rows, totalSavingsCents, totalGoalCents }
}
