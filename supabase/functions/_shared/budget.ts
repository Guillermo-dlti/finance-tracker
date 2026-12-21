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

import { addMonths, daysLeftInMonth, monthOf } from './dates.ts'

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

/** Te costó per category, for limits. */
export function costMap(costs: CategoryCosts): Map<string, number> {
  return new Map(costs.categories.map((c) => [c.categoryId, c.costCents]))
}

export interface FixedItem {
  categoryId: string
  /** Planned monthly amount (the month's limit of the category); 0 if none. */
  plannedCents: number
  /** Gastaste in the category: what was paid, before refunds. */
  spentCents: number
  /** Refunds split into the category. */
  refundedCents: number
  /** Te costó: spent − refunded. */
  costCents: number
  /** Por pagar: planned but not paid yet, max(0, planned − spent); 0 once the month is over. */
  pendingCents: number
  /** No se cargó: what was planned but never paid in a month that is over; 0 while it runs. */
  missedCents: number
  /** Apartado: what the budget sets aside, cost + pending. */
  reservedCents: number
}

export interface FixedSummary {
  items: FixedItem[]
  /** Fijos: sum of what is set aside. */
  totalCents: number
  /** Fijos por pagar. */
  pendingCents: number
}

/**
 * Fixed categories of the month. Whether one is paid goes by gross spending
 * (a refunded fixed expense is still paid), so Por pagar = max(0, planned −
 * spent). What it sets aside is what it cost plus what is still to pay, so
 * "Libre para lo demás" is real from day 1 and a refund frees its part.
 * Once the month is over (`closed`), what was not paid will not be: it is
 * not pending and sets nothing aside, it is only reported as missed.
 */
export function fixedCosts(
  fixedCategoryIds: string[],
  limits: CategoryLimit[],
  costs: CategoryCosts,
  closed = false,
): FixedSummary {
  const planned = new Map(limits.map((l) => [l.categoryId, l.limitCents]))
  const byId = new Map(costs.categories.map((c) => [c.categoryId, c]))
  const items = fixedCategoryIds.map((categoryId) => {
    const plannedCents = planned.get(categoryId) ?? 0
    const row = byId.get(categoryId)
    const spentCents = row?.spentCents ?? 0
    const refundedCents = row?.refundedCents ?? 0
    const costCents = spentCents - refundedCents
    const unpaidCents = Math.max(0, plannedCents - spentCents)
    const pendingCents = closed ? 0 : unpaidCents
    return {
      categoryId,
      plannedCents,
      spentCents,
      refundedCents,
      costCents,
      pendingCents,
      missedCents: closed ? unpaidCents : 0,
      reservedCents: costCents + pendingCents,
    }
  })
  return {
    items,
    totalCents: items.reduce((sum, i) => sum + i.reservedCents, 0),
    pendingCents: items.reduce((sum, i) => sum + i.pendingCents, 0),
  }
}

/** The category fields fixedCategoryIds needs (a categories row has them). */
export interface FixedCategoryLike {
  id: string
  name: string
  kind: string
  is_fixed: boolean
  archived: boolean
  sort_order: number
}

/** Fixed categories of the month: active ones, plus archived ones with a planned amount. */
export function fixedCategoryIds(
  categoriesById: Map<string, FixedCategoryLike>,
  config: BudgetConfig,
): string[] {
  const planned = new Set(config.limits.map((l) => l.categoryId))
  return [...categoriesById.values()]
    .filter((c) => c.kind === 'expense' && c.is_fixed && (!c.archived || planned.has(c.id)))
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
    .map((c) => c.id)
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
  /** Days left counting today; 0 once the month is over. */
  daysLeft: number
  /** leftCents spread over the days left (counting today); 0 when nothing is left or the month is over. */
  perDayCents: number
  /** The month is before today's: nothing is pending any more. */
  closed: boolean
  /** Ahorraste: real income − cost. */
  savedCents: number
  /** Warning level of cost plus fixed still to pay against the budget. */
  level: BudgetLevel
}

/**
 * Every line of the Budget screen for one month, so the screen only draws.
 * A month before today's is closed: fixed expenses not paid are missed, not
 * pending (see fixedCosts), and there are no days left.
 */
export function budgetTicket(
  config: BudgetConfig,
  totals: MonthlyTotal[],
  month: string,
  fixedCategoryIds: string[],
  today: string,
): BudgetTicket {
  const plan = budgetPlan(config.sources, config.savingsPct)
  const sums = monthSums(totals, month)
  const closed = month < monthOf(today)
  const fixed = fixedCosts(fixedCategoryIds, config.limits, categoryCosts(totals, month), closed)
  const committed = sums.costCents + fixed.pendingCents
  const left = closed
    ? { remainingCents: plan.budgetCents - committed, daysLeft: 0, perDayCents: 0 }
    : remaining(plan.budgetCents, committed, today)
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
    closed,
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
  /** Size on the bar, in cents; the bar always measures what you can spend. */
  cents: number
}

export interface StackedBar {
  /** Top categories by cost, "others", fixed still to pay, what is left. */
  segments: BarSegment[]
  /** The bar's length: Puedes gastar. */
  budgetCents: number
  /** Te quedan (0 when nothing is left). */
  leftCents: number
  /** Past the budget, counting fixed still to pay; 0 when it fits. */
  overCents: number
  /** True when the excess is only fixed still to pay (nothing was overspent yet). */
  overOnlyByPending: boolean
}

/** Categories shown on their own in the bar and the list; the rest are "Otras". */
export const TOP_CATEGORIES = 3

/**
 * Segments of the budget bar. It always measures what you can spend. The
 * spending area is what the month cost (refunds are not drawn: the area
 * already has them subtracted), split among the categories in proportion to
 * what each cost: the top 3 on their own, the rest as "others". Then fixed
 * still to pay, then what is left. When the budget is passed the bar is full
 * and `overCents` says by how much.
 */
export function stackedBar(
  costs: CategoryCosts,
  budgetCents: number,
  pendingFixedCents: number,
): StackedBar {
  const positive = costs.categories.filter((c) => c.costCents > 0)
  const positiveCents = positive.reduce((sum, c) => sum + c.costCents, 0)
  const costCents =
    costs.categories.reduce((sum, c) => sum + c.costCents, 0) - costs.unassignedRefundCents
  const budget = Math.max(0, budgetCents)
  const spentArea = Math.min(Math.max(0, costCents), budget)
  const pendingArea = Math.min(pendingFixedCents, budget - spentArea)
  const leftCents = budget - spentArea - pendingArea

  // Integer split of the spending area, in proportion to each category's cost.
  const top = positive.slice(0, TOP_CATEGORIES)
  const rest = positive.slice(TOP_CATEGORIES)
  const groups: Omit<BarSegment, 'cents'>[] = top.map((c) => ({
    key: c.categoryId,
    kind: 'category',
    categoryIds: [c.categoryId],
  }))
  const groupCents = top.map((c) => c.costCents)
  if (rest.length > 0) {
    groups.push({ key: 'others', kind: 'others', categoryIds: rest.map((c) => c.categoryId) })
    groupCents.push(rest.reduce((sum, c) => sum + c.costCents, 0))
  }

  const segments: BarSegment[] = []
  let assigned = 0
  let cumulative = 0
  groups.forEach((g, i) => {
    cumulative += groupCents[i]
    // Rounding the running total keeps the parts adding up to the area.
    const end = positiveCents > 0 ? Math.round((cumulative * spentArea) / positiveCents) : 0
    const cents = end - assigned
    assigned = end
    if (cents > 0) segments.push({ ...g, cents })
  })
  if (pendingArea > 0) {
    segments.push({ key: 'pending', kind: 'pending', categoryIds: [], cents: pendingArea })
  }
  if (leftCents > 0) {
    segments.push({ key: 'left', kind: 'left', categoryIds: [], cents: leftCents })
  }

  const overCents = Math.max(0, Math.max(0, costCents) + pendingFixedCents - budget)
  return {
    segments,
    budgetCents: budget,
    leftCents,
    overCents,
    overOnlyByPending: overCents > 0 && costCents <= budget,
  }
}

export interface CategoryBreakdown {
  /** The top categories by cost, as in the bar. */
  top: CategoryCost[]
  /** Every other category with spending or refunds, largest cost first. */
  others: CategoryCost[]
  othersCostCents: number
  unassignedRefundCents: number
}

/** "¿En qué se fue?": the same top 3 as the bar, then the rest as "Otras". */
export function categoryBreakdown(costs: CategoryCosts): CategoryBreakdown {
  const listed = costs.categories.filter((c) => c.spentCents > 0 || c.refundedCents > 0)
  const positive = listed.filter((c) => c.costCents > 0)
  const top = positive.slice(0, TOP_CATEGORIES)
  const others = listed.filter((c) => !top.includes(c))
  return {
    top,
    others,
    othersCostCents: others.reduce((sum, c) => sum + c.costCents, 0),
    unassignedRefundCents: costs.unassignedRefundCents,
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
