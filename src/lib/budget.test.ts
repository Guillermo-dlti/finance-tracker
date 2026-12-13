import { describe, expect, it } from 'vitest'
import {
  budgetLevel,
  budgetPlan,
  monthSums,
  percentUsed,
  remaining,
  spendingByCategory,
  spentByCategory,
  trend,
  uncategorizedRefunds,
  yearOverview,
  type BudgetConfig,
  type MonthlyTotal,
} from './budget'

const DEBIT = 'acc-debit'
const CARD = 'acc-card'

function total(
  month: string,
  type: MonthlyTotal['type'],
  totalCents: number,
  categoryId: string | null = 'cat-a',
  accountId = DEBIT,
): MonthlyTotal {
  return { month, type, accountId, categoryId, totalCents }
}

describe('budgetPlan', () => {
  it('budget = planned income − savings', () => {
    const plan = budgetPlan(
      [
        { name: 'Sueldo', amountCents: 2_000_000 },
        { name: 'Apoyo', amountCents: 500_000 },
      ],
      20,
    )
    expect(plan).toEqual({
      plannedIncomeCents: 2_500_000,
      savingsGoalCents: 500_000,
      budgetCents: 2_000_000,
    })
  })

  it('rounds the savings goal to whole cents', () => {
    expect(budgetPlan([{ name: 'X', amountCents: 333 }], 15).savingsGoalCents).toBe(50)
  })

  it('works with no sources', () => {
    expect(budgetPlan([], 30)).toEqual({ plannedIncomeCents: 0, savingsGoalCents: 0, budgetCents: 0 })
  })
})

describe('budgetLevel', () => {
  it.each([
    [0, 1000, 'ok'],
    [799, 1000, 'ok'],
    [800, 1000, 'warning'],
    [999, 1000, 'warning'],
    [1000, 1000, 'over'],
    [1500, 1000, 'over'],
    [0, 0, 'ok'],
    [1, 0, 'over'],
  ] as const)('%d of %d → %s', (spent, limit, level) => {
    expect(budgetLevel(spent, limit)).toBe(level)
  })
})

describe('percentUsed', () => {
  it('floors and can pass 100', () => {
    expect(percentUsed(799, 1000)).toBe(79)
    expect(percentUsed(1500, 1000)).toBe(150)
    expect(percentUsed(5, 0)).toBe(100)
  })
})

describe('remaining', () => {
  it('splits what is left over the days left, counting today', () => {
    // Dec 13 → 19 days left including today.
    expect(remaining(2_000_000, 1_050_000, '2026-12-13')).toEqual({
      remainingCents: 950_000,
      daysLeft: 19,
      perDayCents: 50_000,
    })
  })

  it('on the last day all that is left is for today', () => {
    expect(remaining(1000, 400, '2026-12-31').perDayCents).toBe(600)
  })

  it('is negative and zero per day when overspent', () => {
    expect(remaining(1000, 1200, '2026-12-10')).toMatchObject({
      remainingCents: -200,
      perDayCents: 0,
    })
  })
})

describe('monthSums', () => {
  const totals = [
    total('2026-12', 'expense', 300),
    total('2026-12', 'expense', 200, 'cat-b', CARD),
    total('2026-12', 'income', 1000),
    total('2026-11', 'expense', 999),
  ]

  it('adds a month across accounts', () => {
    expect(monthSums(totals, '2026-12')).toEqual({ incomeCents: 1000, expenseCents: 500, refundCents: 0 })
  })

  it('filters by account', () => {
    expect(monthSums(totals, '2026-12', CARD)).toEqual({ incomeCents: 0, expenseCents: 200, refundCents: 0 })
  })
})

describe('spendingByCategory', () => {
  const totals = [
    total('2026-12', 'expense', 300, 'cat-a', DEBIT),
    total('2026-12', 'expense', 100, 'cat-a', CARD),
    total('2026-12', 'expense', 500, 'cat-b', CARD),
    total('2026-12', 'income', 9999, 'cat-income'),
    total('2026-11', 'expense', 9999, 'cat-c'),
  ]

  it('groups expenses by category, largest first', () => {
    expect(spendingByCategory(totals, '2026-12')).toEqual([
      { categoryId: 'cat-b', cents: 500 },
      { categoryId: 'cat-a', cents: 400 },
    ])
  })

  it('filters by account', () => {
    expect(spendingByCategory(totals, '2026-12', DEBIT)).toEqual([{ categoryId: 'cat-a', cents: 300 }])
  })
})

describe('trend', () => {
  it('returns the last months oldest first, with empty months as zero', () => {
    const totals = [
      total('2026-12', 'expense', 100),
      total('2026-10', 'income', 500),
      total('2027-01', 'expense', 999),
    ]
    expect(trend(totals, '2026-12', 3)).toEqual([
      { month: '2026-10', incomeCents: 500, expenseCents: 0, refundCents: 0 },
      { month: '2026-11', incomeCents: 0, expenseCents: 0, refundCents: 0 },
      { month: '2026-12', incomeCents: 0, expenseCents: 100, refundCents: 0 },
    ])
  })

  it('crosses the year boundary', () => {
    expect(trend([], '2027-02', 6).map((p) => p.month)).toEqual([
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ])
  })
})

describe('yearOverview', () => {
  const config = (month: string, savingsPct: number): BudgetConfig => ({
    month,
    savingsPct,
    sources: [{ name: 'Sueldo', amountCents: 10_000 }],
    limits: [],
  })

  const totals = [
    total('2026-01', 'income', 10_000),
    total('2026-01', 'expense', 9_000),
    total('2026-02', 'income', 10_000),
    total('2026-02', 'expense', 7_000),
    total('2026-03', 'income', 10_000),
    total('2026-03', 'expense', 2_000),
  ]

  it('compares savings with the goal through the current month', () => {
    const overview = yearOverview(totals, [config('2026-02', 20), config('2026-03', 10)], 2026, '2026-03-15')
    expect(overview.rows).toEqual([
      { month: '2026-01', incomeCents: 10_000, expenseCents: 9_000, refundCents: 0, savingsCents: 1_000, goalCents: null, inProgress: false },
      { month: '2026-02', incomeCents: 10_000, expenseCents: 7_000, refundCents: 0, savingsCents: 3_000, goalCents: 2_000, inProgress: false },
      { month: '2026-03', incomeCents: 10_000, expenseCents: 2_000, refundCents: 0, savingsCents: 8_000, goalCents: 1_000, inProgress: true },
    ])
  })

  it('totals only months with a configuration', () => {
    const overview = yearOverview(totals, [config('2026-02', 20), config('2026-03', 10)], 2026, '2026-03-15')
    expect(overview.totalSavingsCents).toBe(11_000)
    expect(overview.totalGoalCents).toBe(3_000)
  })

  it('shows the whole year for a past year', () => {
    expect(yearOverview([], [], 2025, '2026-03-15').rows).toHaveLength(12)
  })
})

describe('refunds', () => {
  const GAS = 'cat-gas'
  const FOOD = 'cat-food'

  // Gasoline paid with the card and refunded into debit; the card payment is a
  // transfer, so it never reaches monthly_totals.
  const gasolineCase = [
    total('2026-12', 'expense', 100_000, GAS, CARD),
    total('2026-12', 'refund', 100_000, GAS, DEBIT),
    total('2026-12', 'expense', 30_000, FOOD, DEBIT),
    total('2026-12', 'income', 2_000_000, 'cat-salary', DEBIT),
  ]

  it('gasoline refunded in full leaves budget spending and savings untouched', () => {
    const sums = monthSums(gasolineCase, '2026-12')
    expect(sums).toEqual({ incomeCents: 2_000_000, expenseCents: 30_000, refundCents: 100_000 })
    expect(sums.incomeCents - sums.expenseCents).toBe(1_970_000)
  })

  it('subtracts a covered refund from its category and its limit', () => {
    expect(spentByCategory(gasolineCase, '2026-12').get(GAS)).toBe(0)
  })

  it('leaves fully refunded categories out of the chart', () => {
    expect(spendingByCategory(gasolineCase, '2026-12')).toEqual([{ categoryId: FOOD, cents: 30_000 }])
  })

  it('a partial refund leaves the rest in the category', () => {
    const totals = [total('2026-12', 'expense', 1_000, GAS), total('2026-12', 'refund', 400, GAS)]
    expect(spendingByCategory(totals, '2026-12')).toEqual([{ categoryId: GAS, cents: 600 }])
  })

  it('a refund without a category only lowers the month total', () => {
    const totals = [total('2026-12', 'expense', 1_000, FOOD), total('2026-12', 'refund', 250, null)]
    expect(monthSums(totals, '2026-12').expenseCents).toBe(750)
    expect(spendingByCategory(totals, '2026-12')).toEqual([{ categoryId: FOOD, cents: 1_000 }])
    expect(uncategorizedRefunds(totals, '2026-12')).toBe(250)
    expect(uncategorizedRefunds(totals, '2026-12', CARD)).toBe(0)
  })

  it('counts refunds by account when filtering', () => {
    expect(monthSums(gasolineCase, '2026-12', CARD).expenseCents).toBe(100_000)
    expect(monthSums(gasolineCase, '2026-12', DEBIT).expenseCents).toBe(-70_000)
  })
})
