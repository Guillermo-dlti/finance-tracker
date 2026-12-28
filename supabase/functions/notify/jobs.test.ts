import { describe, expect, it } from 'vitest'
import type { BudgetConfig, MonthlyTotal } from '../_shared/budget.ts'
import {
  DEFAULT_PREFERENCES,
  type Claim,
  type Preferences,
  type PushSender,
  type PushStore,
} from '../_shared/push.ts'
import type { CardAccount, CategoryRow, NotifyData, TxRow } from './data.ts'
import { rangeCost, runScheduled } from './jobs.ts'

// Invented user, categories, card and amounts. Mexico City is UTC−6.
const USER = 'user-1'
const mx = (date: string, hour: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + (hour + 6) * 3_600_000)

const categories: CategoryRow[] = [
  { id: 'food', name: 'Comida', kind: 'expense', is_fixed: false, is_refund: false, archived: false, sort_order: 1, role: null },
  { id: 'rent', name: 'Renta', kind: 'expense', is_fixed: true, is_refund: false, archived: false, sort_order: 0, role: null },
  { id: 'refund', name: 'Reembolso', kind: 'income', is_fixed: false, is_refund: true, archived: false, sort_order: 2, role: null },
  { id: 'debt-out', name: 'Pago de deuda', kind: 'expense', is_fixed: false, is_refund: false, archived: false, sort_order: 3, role: 'debt_settlement' },
  { id: 'debt-in', name: 'Cobro de deuda', kind: 'income', is_fixed: false, is_refund: false, archived: false, sort_order: 4, role: 'debt_settlement' },
]

interface World {
  config: BudgetConfig | null
  totals: MonthlyTotal[]
  cards: CardAccount[]
  transactions: TxRow[]
  prefs: Partial<Preferences>
  failTransactions?: boolean
}

function setup(world: Partial<World> = {}) {
  const w: World = {
    config: {
      month: '2026-12',
      savingsPct: 0,
      sources: [{ name: 'Sueldo', amountCents: 1_000_000 }],
      limits: [],
    },
    totals: [],
    cards: [],
    transactions: [],
    prefs: {},
    ...world,
  }
  const ensured: string[] = []
  const data: NotifyData = {
    usersWithDevices: async () => [USER],
    creditCards: async () => w.cards,
    ensureMonth: async (_u, month) => {
      ensured.push(month)
    },
    budgetConfig: async (_u, month) => (w.config ? { ...w.config, month } : null),
    monthlyTotals: async (_u, month) => w.totals.filter((t) => t.month === month),
    categories: async () => categories,
    confirmedTransactions: async (_u, from, to, accountId) => {
      if (w.failTransactions) throw new Error('database unavailable')
      return w.transactions.filter(
        (t) => t.occurred_on >= from && t.occurred_on <= to && (!accountId || t.account_id === accountId),
      )
    },
  }
  const claimed = new Set<string>()
  const store: PushStore = {
    preferences: async () => ({ ...DEFAULT_PREFERENCES, ...w.prefs }),
    subscriptions: async () => [{ id: 's1', endpoint: 'https://push.example.invalid/1', p256dh: 'k', auth: 'a' }],
    deleteSubscription: async () => {},
    claim: async (_u: string, c: Claim) => {
      const key = `${c.kind}|${c.periodKey}`
      if (claimed.has(key)) return false
      claimed.add(key)
      return true
    },
  }
  const sent: { title: string; body: string; url: string }[] = []
  const sender: PushSender = {
    send: async (_t, payload) => {
      sent.push(JSON.parse(payload))
      return 201
    },
  }
  const run = (instant: Date) => runScheduled(data, store, sender, instant)
  return { w, run, sent, claimed, ensured }
}

const spent = (cents: number, categoryId = 'food'): MonthlyTotal => ({
  month: '2026-12',
  type: 'expense',
  accountId: 'acc',
  categoryId,
  totalCents: cents,
})

const tx = (fields: Partial<TxRow>): TxRow => ({
  type: 'expense',
  amount_cents: 0,
  status: 'confirmed',
  account_id: 'card-1',
  occurred_on: '2026-12-10',
  category_id: 'food',
  ...fields,
})

describe('budget notifications', () => {
  it('warns once at 80 % of what you can spend', async () => {
    const { run, sent } = setup({ totals: [spent(850_000)] })
    await run(mx('2026-12-15', 10))
    await run(mx('2026-12-15', 11))
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({
      title: 'Llevas el 80 % de lo que puedes gastar',
      url: '/presupuesto',
    })
  })

  it('stays quiet below 80 % and at night', async () => {
    const low = setup({ totals: [spent(500_000)] })
    await low.run(mx('2026-12-15', 10))
    expect(low.sent).toEqual([])

    const night = setup({ totals: [spent(950_000)] })
    await night.run(mx('2026-12-15', 23))
    await night.run(mx('2026-12-16', 3))
    expect(night.sent).toEqual([])
  })

  it('counts fixed still to pay, like the app', async () => {
    // 600,000 spent on food + 300,000 rent planned and unpaid = 90 %.
    const { w, run, sent } = setup({ totals: [spent(600_000)] })
    w.config!.limits = [{ categoryId: 'rent', limitCents: 300_000 }]
    await run(mx('2026-12-15', 10))
    expect(sent[0]?.title).toBe('Llevas el 80 % de lo que puedes gastar')
  })

  it('sends only the 100 % notice when both thresholds are crossed at once', async () => {
    const { run, sent, claimed } = setup({ totals: [spent(1_150_000)] })
    await run(mx('2026-12-15', 10))
    expect(sent).toEqual([
      expect.objectContaining({ title: 'Te pasaste del presupuesto', body: 'Te pasaste por $1,500.00' }),
    ])
    expect(claimed).toEqual(new Set(['budget_100|2026-12', 'budget_80|2026-12']))
  })

  it('sends 80 % and later 100 % once each in the month', async () => {
    const { w, run, sent } = setup({ totals: [spent(850_000)] })
    await run(mx('2026-12-15', 10))
    w.totals = [spent(1_050_000)]
    await run(mx('2026-12-16', 10))
    await run(mx('2026-12-17', 10))
    expect(sent.map((s) => s.title)).toEqual([
      'Llevas el 80 % de lo que puedes gastar',
      'Te pasaste del presupuesto',
    ])
  })

  it('needs a budget', async () => {
    const { run, sent } = setup({ config: null, totals: [spent(850_000)] })
    await run(mx('2026-12-15', 10))
    expect(sent).toEqual([])
  })

  it('respects the switch', async () => {
    const { run, sent, claimed } = setup({ totals: [spent(850_000)], prefs: { budget: false } })
    await run(mx('2026-12-15', 10))
    expect(sent).toEqual([])
    expect(claimed.size).toBe(0)
  })
})

describe('start of the month', () => {
  it('prepares the month and announces what you can spend, once', async () => {
    const { run, sent, ensured } = setup()
    await run(mx('2027-01-01', 9))
    await run(mx('2027-01-01', 10))
    expect(ensured).toContain('2027-01')
    expect(sent.filter((s) => s.title.startsWith('Tu presupuesto'))).toEqual([
      expect.objectContaining({
        title: 'Tu presupuesto de enero está listo',
        body: 'Puedes gastar $10,000.00',
      }),
    ])
  })

  it('waits until 9:00', async () => {
    const { run, sent } = setup()
    await run(mx('2027-01-01', 8))
    expect(sent).toEqual([])
  })
})

describe('weekly summary', () => {
  it('sends Monday–Sunday cost minus refunds and what is left, on Sunday evening', async () => {
    const { run, sent } = setup({
      totals: [spent(400_000)],
      transactions: [
        tx({ amount_cents: 100_000, occurred_on: '2026-12-07' }),
        tx({ amount_cents: 50_000, occurred_on: '2026-12-13' }),
        tx({ type: 'income', amount_cents: 20_000, occurred_on: '2026-12-10', category_id: 'refund' }),
        // Outside the week, a salary and a transfer: none count.
        tx({ amount_cents: 999_999, occurred_on: '2026-12-06' }),
        tx({ type: 'income', amount_cents: 500_000, occurred_on: '2026-12-10', category_id: null }),
        tx({ type: 'transfer', amount_cents: 70_000, occurred_on: '2026-12-10', category_id: null }),
      ],
    })
    await run(mx('2026-12-13', 18))
    await run(mx('2026-12-13', 19))
    expect(sent.filter((s) => s.title === 'Tu semana')).toEqual([
      expect.objectContaining({ body: 'Te costó $1,300.00 · te quedan $6,000.00 del mes' }),
    ])
  })

  it('is not sent before 18:00 or on other days', async () => {
    const { run, sent } = setup()
    await run(mx('2026-12-13', 17))
    await run(mx('2026-12-12', 18))
    expect(sent.filter((s) => s.title === 'Tu semana')).toEqual([])
  })
})

describe('credit card', () => {
  const card: CardAccount = { id: 'card-1', name: 'Tarjeta', statementDay: 4 }

  it('reminds the cut the evening before with the current period', async () => {
    const { run, sent } = setup({
      cards: [card],
      transactions: [
        tx({ amount_cents: 120_000, occurred_on: '2026-11-20' }),
        tx({ amount_cents: 30_000, occurred_on: '2026-12-03' }),
        // Previous period: not counted.
        tx({ amount_cents: 777_700, occurred_on: '2026-11-04' }),
      ],
    })
    await run(mx('2026-12-03', 19))
    await run(mx('2026-12-03', 20))
    expect(sent.filter((s) => s.title === 'Mañana corta tu tarjeta')).toEqual([
      expect.objectContaining({
        body: 'Tarjeta · llevas $1,500.00 en este periodo',
        url: '/cuentas/card-1',
      }),
    ])
  })

  it('reminds the payment the day after the cut with the statement balance', async () => {
    const { run, sent } = setup({
      cards: [card],
      transactions: [
        tx({ amount_cents: 120_000, occurred_on: '2026-11-20' }),
        tx({ type: 'income', amount_cents: 20_000, occurred_on: '2026-11-25', category_id: 'refund' }),
        // Today's purchase belongs to the new period.
        tx({ amount_cents: 55_500, occurred_on: '2026-12-05' }),
      ],
    })
    await run(mx('2026-12-05', 9))
    expect(sent.filter((s) => s.title.startsWith('Hoy toca pagar'))).toEqual([
      expect.objectContaining({ title: 'Hoy toca pagar tu tarjeta · $1,000.00', body: 'Tarjeta · saldo al corte' }),
    ])
  })

  it('does not remind a payment of $0', async () => {
    const { run, sent, claimed } = setup({ cards: [card] })
    await run(mx('2026-12-05', 9))
    expect(sent.filter((s) => s.title.startsWith('Hoy toca pagar'))).toEqual([])
    expect([...claimed].some((k) => k.startsWith('card_payment'))).toBe(false)
  })
})

describe('rangeCost', () => {
  it('ignores income that is not a refund', async () => {
    const { w } = setup()
    w.transactions = [
      tx({ amount_cents: 10_000 }),
      tx({ type: 'income', amount_cents: 4_000, category_id: 'refund' }),
      tx({ type: 'income', amount_cents: 90_000, category_id: 'salary' }),
    ]
    const data = {
      categories: async () => categories,
      confirmedTransactions: async () => w.transactions,
    } as unknown as NotifyData
    expect(await rangeCost(data, USER, '2026-12-01', '2026-12-31')).toBe(6_000)
  })
})

describe('debts', () => {
  it('only takes the refund out of a payment with parts', async () => {
    const data = {
      categories: async () => categories,
      confirmedTransactions: async () => [
        tx({ amount_cents: 90_000 }),
        tx({
          type: 'income',
          amount_cents: 75_000,
          category_id: 'refund',
          income_parts: [{ amount_cents: 40_000 }, { amount_cents: 5_000 }],
        }),
      ],
    } as unknown as NotifyData
    expect(await rangeCost(data, USER, '2026-12-01', '2026-12-31')).toBe(60_000)
  })

  it('leaves paying and collecting debts out of the week', async () => {
    const data = {
      categories: async () => categories,
      confirmedTransactions: async () => [
        tx({ amount_cents: 10_000 }),
        tx({ amount_cents: 25_000, category_id: 'debt-out' }),
        tx({ type: 'income', amount_cents: 30_000, category_id: 'debt-in' }),
      ],
    } as unknown as NotifyData
    expect(await rangeCost(data, USER, '2026-12-01', '2026-12-31')).toBe(10_000)
  })
})

describe('errors', () => {
  it('keeps going when one job fails', async () => {
    const { run, sent } = setup({ totals: [spent(850_000)], failTransactions: true })
    const outcomes = await run(mx('2026-12-13', 18))
    expect(outcomes.find((o) => o.job === 'weekly')?.error).toBe('database unavailable')
    expect(outcomes.find((o) => o.job === 'budget')?.result?.status).toBe('sent')
    expect(sent.map((s) => s.title)).toEqual(['Llevas el 80 % de lo que puedes gastar'])
  })
})
