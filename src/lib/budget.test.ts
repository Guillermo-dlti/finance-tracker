import { describe, expect, it } from 'vitest'
import {
  budgetLevel,
  budgetPlan,
  budgetTicket,
  categoryBreakdown,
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
  const gym = [{ categoryId: 'cat-gym', limitCents: 59_900 }]
  const laptop = [{ categoryId: 'cat-laptop', limitCents: 229_200 }]
  const fixed = (limits: { categoryId: string; limitCents: number }[], totals: MonthlyTotal[]) =>
    fixedCosts(
      limits.map((l) => l.categoryId),
      limits,
      categoryCosts(totals, '2026-12'),
    ).items[0]

  it('a refunded fixed expense is paid and sets nothing aside', () => {
    expect(
      fixed(gym, [
        total('2026-12', 'expense', 74_800, 'cat-gym'),
        total('2026-12', 'refund', 74_800, 'cat-gym'),
      ]),
    ).toEqual({
      categoryId: 'cat-gym',
      plannedCents: 59_900,
      spentCents: 74_800,
      refundedCents: 74_800,
      costCents: 0,
      pendingCents: 0,
      missedCents: 0,
      reservedCents: 0,
    })
  })

  it('once the month is over, what was not paid is missed and sets nothing aside', () => {
    const closed = (limits: { categoryId: string; limitCents: number }[], totals: MonthlyTotal[]) =>
      fixedCosts(
        limits.map((l) => l.categoryId),
        limits,
        categoryCosts(totals, '2026-12'),
        true,
      )
    const never = closed(gym, [])
    expect(never.items[0]).toMatchObject({ pendingCents: 0, missedCents: 59_900, reservedCents: 0 })
    expect(never).toMatchObject({ totalCents: 0, pendingCents: 0 })
    const part = closed(laptop, [total('2026-12', 'expense', 100_000, 'cat-laptop')])
    expect(part.items[0]).toMatchObject({ pendingCents: 0, missedCents: 129_200, reservedCents: 100_000 })
    const paid = closed(gym, [total('2026-12', 'expense', 59_900, 'cat-gym')])
    expect(paid.items[0]).toMatchObject({ pendingCents: 0, missedCents: 0, reservedCents: 59_900 })
  })

  it('before paying, sets aside and still owes the planned amount', () => {
    expect(fixed(gym, [])).toMatchObject({ spentCents: 0, reservedCents: 59_900, pendingCents: 59_900 })
    expect(fixed(laptop, [])).toMatchObject({
      plannedCents: 229_200,
      reservedCents: 229_200,
      pendingCents: 229_200,
    })
  })

  it('after paying, sets aside what it cost and owes nothing', () => {
    expect(fixed(gym, [total('2026-12', 'expense', 59_900, 'cat-gym')])).toMatchObject({
      spentCents: 59_900,
      costCents: 59_900,
      reservedCents: 59_900,
      pendingCents: 0,
    })
  })

  it('sums what is set aside and what is still to pay', () => {
    const limits = [
      { categoryId: 'cat-rent', limitCents: 1_200_000 },
      { categoryId: 'cat-subs', limitCents: 60_000 },
      { categoryId: 'cat-food', limitCents: 500_000 },
    ]
    const totals = [
      total('2026-12', 'expense', 1_200_000, 'cat-rent'),
      total('2026-12', 'expense', 20_000, 'cat-subs'),
    ]
    const summary = fixedCosts(['cat-rent', 'cat-subs', 'cat-gym'], limits, categoryCosts(totals, '2026-12'))
    expect(summary.items.map((i) => [i.reservedCents, i.pendingCents])).toEqual([
      [1_200_000, 0],
      [60_000, 40_000],
      [0, 0],
    ])
    expect(summary.totalCents).toBe(1_260_000)
    expect(summary.pendingCents).toBe(40_000)
  })

  it('counts the actual cost when it passes the plan', () => {
    const summary = fixedCosts(
      ['cat-rent'],
      [{ categoryId: 'cat-rent', limitCents: 1_000 }],
      categoryCosts([total('2026-12', 'expense', 1_500, 'cat-rent')], '2026-12'),
    )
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

  it('the current month is open: fixed still to pay count and days are left', () => {
    const t = budgetTicket(config, totals, '2026-12', ['cat-rent', 'cat-subs'], '2026-12-31')
    expect(t).toMatchObject({ closed: false, daysLeft: 1, leftCents: 1_140_000, perDayCents: 1_140_000 })
    expect(t.fixed).toMatchObject({ pendingCents: 60_000, totalCents: 1_260_000 })
  })

  it('a past month is closed: fixed not paid are missed, nothing is pending, no days left', () => {
    const t = budgetTicket(config, totals, '2026-12', ['cat-rent', 'cat-subs'], '2027-01-02')
    expect(t).toMatchObject({
      closed: true,
      budgetCents: 3_200_000,
      costCents: 2_000_000,
      overCents: 0,
      leftCents: 3_200_000 - 2_000_000, // what was left, without the missed fixed
      daysLeft: 0,
      perDayCents: 0,
      savedCents: 2_000_000,
      freeCents: 3_200_000 - 1_200_000, // only the rent that was paid is set aside
      level: 'ok',
    })
    expect(t.fixed).toMatchObject({ pendingCents: 0, totalCents: 1_200_000 })
    expect(t.fixed.items.map((i) => [i.categoryId, i.missedCents])).toEqual([
      ['cat-rent', 0],
      ['cat-subs', 60_000],
    ])
  })

  it('a past month passed the budget the same way as while it ran', () => {
    const over = [...totals, total('2026-11', 'expense', 9_000_000, 'cat-food')]
    const t = budgetTicket({ ...config, month: '2026-11' }, over, '2026-11', [], '2026-12-14')
    expect(t).toMatchObject({ closed: true, costCents: 9_000_000, overCents: 5_800_000, level: 'over' })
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
  const parts = (bar: ReturnType<typeof stackedBar>) => bar.segments.map((s) => [s.key, s.cents])

  it('always measures what you can spend: categories, fixed still to pay, what is left', () => {
    const bar = stackedBar(costs([['cat-rent', 6_000], ['cat-food', 2_000]]), 10_000, 500)
    expect(parts(bar)).toEqual([
      ['cat-rent', 6_000],
      ['cat-food', 2_000],
      ['pending', 500],
      ['left', 1_500],
    ])
    expect(bar.budgetCents).toBe(10_000)
    expect(bar.leftCents).toBe(1_500)
    expect(bar.overCents).toBe(0)
  })

  it('shows the top 3 categories and groups the rest as others', () => {
    const bar = stackedBar(
      costs([['a', 4_000], ['b', 2_000], ['c', 1_000], ['d', 500], ['e', 300]]),
      10_000,
      0,
    )
    expect(parts(bar)).toEqual([
      ['a', 4_000],
      ['b', 2_000],
      ['c', 1_000],
      ['others', 800],
      ['left', 2_200],
    ])
    expect(bar.segments[3].categoryIds).toEqual(['d', 'e'])
  })

  it('does not draw refunds: unassigned ones shrink the categories in proportion', () => {
    const bar = stackedBar(costs([['a', 6_000], ['b', 2_000]], 1_000), 10_000, 0)
    // Te costó 7,000 split 3:1.
    expect(parts(bar)).toEqual([
      ['a', 5_250],
      ['b', 1_750],
      ['left', 3_000],
    ])
    expect(bar.segments.reduce((sum, s) => sum + s.cents, 0)).toBe(10_000)
  })

  it('leaves out categories refunded beyond what they cost', () => {
    const bar = stackedBar(costs([['a', 3_000], ['b', -500]]), 10_000, 0)
    expect(parts(bar)).toEqual([
      ['a', 2_500],
      ['left', 7_500],
    ])
  })

  it('is full when the budget is passed and says by how much', () => {
    const bar = stackedBar(costs([['a', 9_000], ['b', 2_000]]), 10_000, 500)
    expect(parts(bar)).toEqual([
      ['a', 8_182],
      ['b', 1_818],
    ])
    expect(bar.overCents).toBe(1_500)
    expect(bar.overOnlyByPending).toBe(false)
  })

  it('fixed still to pay can be what passes the budget', () => {
    const bar = stackedBar(costs([['a', 9_000]]), 10_000, 2_000)
    expect(parts(bar)).toEqual([
      ['a', 9_000],
      ['pending', 1_000],
    ])
    expect(bar.overCents).toBe(1_000)
    expect(bar.overOnlyByPending).toBe(true)
  })
})

describe('categoryBreakdown', () => {
  const cost = (categoryId: string, spentCents: number, refundedCents = 0) => ({
    categoryId,
    spentCents,
    refundedCents,
    costCents: spentCents - refundedCents,
  })

  it('lists the same top 3 as the bar and the rest under others', () => {
    const breakdown = categoryBreakdown({
      categories: [cost('a', 5_000), cost('b', 3_000, 500), cost('c', 1_000), cost('d', 400), cost('e', 800, 800)],
      unassignedRefundCents: 200,
    })
    expect(breakdown.top.map((c) => c.categoryId)).toEqual(['a', 'b', 'c'])
    expect(breakdown.others.map((c) => c.categoryId)).toEqual(['d', 'e'])
    expect(breakdown.othersCostCents).toBe(400)
    expect(breakdown.unassignedRefundCents).toBe(200)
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
