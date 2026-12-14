import { describe, expect, it } from 'vitest'
import {
  budgetLevel,
  budgetPlan,
  budgetTicket,
  categoryCosts,
  costMap,
  fixedCosts,
  monthSums,
  percentUsed,
  remaining,
  stackedBar,
  trend,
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
    total('2026-12', 'refund', 50, 'cat-b'),
    total('2026-12', 'income', 1000),
    total('2026-11', 'expense', 999),
  ]

  it('adds a month across accounts: gastaste − te reembolsaron = te costó', () => {
    expect(monthSums(totals, '2026-12')).toEqual({
      incomeCents: 1000,
      spentCents: 500,
      refundCents: 50,
      costCents: 450,
    })
  })

  it('filters by account', () => {
    expect(monthSums(totals, '2026-12', CARD)).toEqual({
      incomeCents: 0,
      spentCents: 200,
      refundCents: 0,
      costCents: 200,
    })
  })
})

describe('categoryCosts', () => {
  const totals = [
    total('2026-12', 'expense', 300, 'cat-a', DEBIT),
    total('2026-12', 'expense', 100, 'cat-a', CARD),
    total('2026-12', 'expense', 500, 'cat-b', CARD),
    total('2026-12', 'refund', 450, 'cat-b', DEBIT),
    total('2026-12', 'refund', 70, null, DEBIT),
    total('2026-12', 'income', 9999, 'cat-income'),
    total('2026-11', 'expense', 9999, 'cat-c'),
  ]

  it('gives spent, refunded and cost per category, largest cost first', () => {
    expect(categoryCosts(totals, '2026-12')).toEqual({
      categories: [
        { categoryId: 'cat-a', spentCents: 400, refundedCents: 0, costCents: 400 },
        { categoryId: 'cat-b', spentCents: 500, refundedCents: 450, costCents: 50 },
      ],
      unassignedRefundCents: 70,
    })
  })

  it('filters by account', () => {
    expect(categoryCosts(totals, '2026-12', CARD)).toEqual({
      categories: [
        { categoryId: 'cat-b', spentCents: 500, refundedCents: 0, costCents: 500 },
        { categoryId: 'cat-a', spentCents: 100, refundedCents: 0, costCents: 100 },
      ],
      unassignedRefundCents: 0,
    })
  })

  it('a refund split across two categories lowers each one', () => {
    const split = [
      total('2026-12', 'expense', 100_000, 'cat-gym'),
      total('2026-12', 'expense', 90_000, 'cat-fun'),
      total('2026-12', 'refund', 74_800, 'cat-gym'),
      total('2026-12', 'refund', 75_200, 'cat-fun'),
    ]
    expect(costMap(categoryCosts(split, '2026-12'))).toEqual(
      new Map([
        ['cat-gym', 25_200],
        ['cat-fun', 14_800],
      ]),
    )
  })
})

describe('fixedCosts', () => {
  it('sets aside the larger of planned and actual cost', () => {
    const costs = new Map([
      ['cat-rent', 1_200_000],
      ['cat-subs', 20_000],
      ['cat-gym', 0],
    ])
    const limits = [
      { categoryId: 'cat-rent', limitCents: 1_200_000 },
      { categoryId: 'cat-subs', limitCents: 60_000 },
      { categoryId: 'cat-food', limitCents: 500_000 },
    ]
    expect(fixedCosts(['cat-rent', 'cat-subs', 'cat-gym'], limits, costs)).toEqual({
      items: [
        { categoryId: 'cat-rent', plannedCents: 1_200_000, costCents: 1_200_000, reservedCents: 1_200_000, pendingCents: 0 },
        { categoryId: 'cat-subs', plannedCents: 60_000, costCents: 20_000, reservedCents: 60_000, pendingCents: 40_000 },
        { categoryId: 'cat-gym', plannedCents: 0, costCents: 0, reservedCents: 0, pendingCents: 0 },
      ],
      totalCents: 1_260_000,
      pendingCents: 40_000,
    })
  })

  it('counts the actual cost when it passes the plan', () => {
    const summary = fixedCosts(['cat-rent'], [{ categoryId: 'cat-rent', limitCents: 1_000 }], new Map([['cat-rent', 1_500]]))
    expect(summary.totalCents).toBe(1_500)
    expect(summary.pendingCents).toBe(0)
  })
})

describe('budgetTicket', () => {
  const config: BudgetConfig = {
    month: '2026-12',
    savingsPct: 20,
    sources: [{ name: 'Sueldo', amountCents: 4_000_000 }],
    limits: [
      { categoryId: 'cat-rent', limitCents: 1_200_000 },
      { categoryId: 'cat-subs', limitCents: 60_000 },
    ],
  }
  const totals = [
    total('2026-12', 'income', 4_000_000, 'cat-salary'),
    total('2026-12', 'expense', 1_200_000, 'cat-rent'),
    total('2026-12', 'expense', 495_000, 'cat-food'),
    total('2026-12', 'expense', 455_000, 'cat-gym'),
    total('2026-12', 'refund', 75_000, 'cat-food'),
    total('2026-12', 'refund', 75_000, null),
  ]

  it('shows every operation of the month', () => {
    const t = budgetTicket(config, totals, '2026-12', ['cat-rent', 'cat-subs'], '2026-12-14')
    expect(t).toMatchObject({
      plannedIncomeCents: 4_000_000,
      savingsGoalCents: 800_000,
      budgetCents: 3_200_000, // Puedes gastar
      freeCents: 3_200_000 - 1_260_000, // Libre para lo demás
      spentCents: 2_150_000, // Gastaste
      refundCents: 150_000, // Te reembolsaron
      costCents: 2_000_000, // Te costó
      overCents: 0,
      leftCents: 3_200_000 - 2_000_000 - 60_000, // minus fixed still to pay
      daysLeft: 18,
      perDayCents: Math.floor(1_140_000 / 18),
      incomeCents: 4_000_000,
      savedCents: 2_000_000, // Ahorraste
      level: 'ok',
    })
    expect(t.fixed.pendingCents).toBe(60_000)
  })

  it('says by how much the budget was passed', () => {
    const over = [...totals, total('2026-12', 'expense', 1_500_000, 'cat-food')]
    const t = budgetTicket(config, over, '2026-12', [], '2026-12-14')
    expect(t.overCents).toBe(300_000)
    expect(t.leftCents).toBe(-300_000)
    expect(t.perDayCents).toBe(0)
    expect(t.level).toBe('over')
  })

  it('fixed still to pay can leave nothing even before passing the budget', () => {
    const t = budgetTicket(
      { ...config, limits: [{ categoryId: 'cat-subs', limitCents: 1_300_000 }] },
      totals,
      '2026-12',
      ['cat-subs'],
      '2026-12-14',
    )
    expect(t.overCents).toBe(0)
    expect(t.leftCents).toBe(3_200_000 - 2_000_000 - 1_300_000)
    expect(t.level).toBe('over')
  })
})

describe('stackedBar', () => {
  const costs = (categories: [string, number][], unassigned = 0) => ({
    categories: categories.map(([categoryId, costCents]) => ({
      categoryId,
      spentCents: costCents,
      refundedCents: 0,
      costCents,
    })),
    unassignedRefundCents: unassigned,
  })

  it('lays categories, fixed still to pay and what is left along the budget', () => {
    const bar = stackedBar(costs([['cat-rent', 6_000], ['cat-food', 2_000]]), 10_000, 500)
    expect(bar.segments).toEqual([
      { key: 'cat-rent', kind: 'category', categoryIds: ['cat-rent'], startCents: 0, cents: 6_000 },
      { key: 'cat-food', kind: 'category', categoryIds: ['cat-food'], startCents: 6_000, cents: 2_000 },
      { key: 'pending', kind: 'pending', categoryIds: [], startCents: 8_000, cents: 500 },
      { key: 'left', kind: 'left', categoryIds: [], startCents: 8_500, cents: 1_500 },
    ])
    expect(bar.scaleCents).toBe(10_000)
    expect(bar.overCents).toBe(0)
    expect(bar.refundOverlay).toBeNull()
  })

  it('groups categories under 3 % as others', () => {
    const bar = stackedBar(costs([['cat-a', 5_000], ['cat-b', 200], ['cat-c', 100]]), 10_000, 0)
    expect(bar.segments.map((s) => [s.key, s.cents])).toEqual([
      ['cat-a', 5_000],
      ['others', 300],
      ['left', 4_700],
    ])
    expect(bar.segments[1].categoryIds).toEqual(['cat-b', 'cat-c'])
  })

  it('keeps a single small category on its own', () => {
    const bar = stackedBar(costs([['cat-a', 5_000], ['cat-b', 100]]), 10_000, 0)
    expect(bar.segments.map((s) => s.key)).toEqual(['cat-a', 'cat-b', 'left'])
  })

  it('draws unassigned refunds over the end of the categories', () => {
    const bar = stackedBar(costs([['cat-a', 6_000], ['cat-b', 2_000]], 1_000), 10_000, 0)
    expect(bar.refundOverlay).toEqual({ startCents: 7_000, cents: 1_000 })
    // What is left starts at te costó (8,000 − 1,000).
    expect(bar.segments.at(-1)).toEqual({ key: 'left', kind: 'left', categoryIds: [], startCents: 7_000, cents: 3_000 })
  })

  it('grows past the budget and says by how much', () => {
    const bar = stackedBar(costs([['cat-a', 9_000], ['cat-b', 2_000]]), 10_000, 500)
    expect(bar.scaleCents).toBe(11_500)
    expect(bar.budgetCents).toBe(10_000)
    expect(bar.overCents).toBe(1_500)
    expect(bar.segments.map((s) => s.kind)).toEqual(['category', 'category', 'pending'])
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
      { month: '2026-10', incomeCents: 500, spentCents: 0, refundCents: 0, costCents: 0 },
      { month: '2026-11', incomeCents: 0, spentCents: 0, refundCents: 0, costCents: 0 },
      { month: '2026-12', incomeCents: 0, spentCents: 100, refundCents: 0, costCents: 100 },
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
      { month: '2026-01', incomeCents: 10_000, spentCents: 9_000, refundCents: 0, costCents: 9_000, savingsCents: 1_000, goalCents: null, inProgress: false },
      { month: '2026-02', incomeCents: 10_000, spentCents: 7_000, refundCents: 0, costCents: 7_000, savingsCents: 3_000, goalCents: 2_000, inProgress: false },
      { month: '2026-03', incomeCents: 10_000, spentCents: 2_000, refundCents: 0, costCents: 2_000, savingsCents: 8_000, goalCents: 1_000, inProgress: true },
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
    expect(sums).toEqual({ incomeCents: 2_000_000, spentCents: 130_000, refundCents: 100_000, costCents: 30_000 })
    expect(sums.incomeCents - sums.costCents).toBe(1_970_000)
  })

  it('subtracts a split refund from its category and its limit', () => {
    expect(costMap(categoryCosts(gasolineCase, '2026-12')).get(GAS)).toBe(0)
  })

  it('a refunded category shows what was spent and what was paid back', () => {
    expect(categoryCosts(gasolineCase, '2026-12').categories).toContainEqual({
      categoryId: GAS,
      spentCents: 100_000,
      refundedCents: 100_000,
      costCents: 0,
    })
  })

  it('a refund without a category only lowers the month total', () => {
    const totals = [total('2026-12', 'expense', 1_000, FOOD), total('2026-12', 'refund', 250, null)]
    expect(monthSums(totals, '2026-12').costCents).toBe(750)
    const costs = categoryCosts(totals, '2026-12')
    expect(costs.categories).toEqual([{ categoryId: FOOD, spentCents: 1_000, refundedCents: 0, costCents: 1_000 }])
    expect(costs.unassignedRefundCents).toBe(250)
    expect(categoryCosts(totals, '2026-12', CARD).unassignedRefundCents).toBe(0)
  })

  it('counts refunds by account when filtering', () => {
    expect(monthSums(gasolineCase, '2026-12', CARD).costCents).toBe(100_000)
    expect(monthSums(gasolineCase, '2026-12', DEBIT).costCents).toBe(-70_000)
  })
})
