// The automatic notifications: budget thresholds, card statement and
// payment, weekly summary and start of the month. dueJobs decides what is due
// at this hour (Mexico City); each job computes its numbers with the same code
// as the app and sends through sendToUser, which claims it in
// notification_log so it goes out once.

import { creditPeriodCharges } from '../_shared/balances.ts'
import { budgetTicket, fixedCategoryIds, type BudgetTicket } from '../_shared/budget.ts'
import { creditPeriod, previousCreditPeriod } from '../_shared/dates.ts'
import {
  budgetMessage,
  cardCutMessage,
  cardPaymentMessage,
  monthStartMessage,
  weeklyMessage,
} from '../_shared/notifications/messages.ts'
import { dueJobs, mexicoCityTime, type DueJob } from '../_shared/notifications/schedule.ts'
import { sendToUser, type PushSender, type PushStore, type SendResult } from '../_shared/push.ts'
import type { CardAccount, NotifyData } from './data.ts'

export interface JobOutcome {
  userId: string
  job: DueJob['kind']
  result?: SendResult
  error?: string
}

/** The month's budget ticket as the app shows it, or null without a configuration. */
export async function monthTicket(
  data: NotifyData,
  userId: string,
  month: string,
  today: string,
): Promise<BudgetTicket | null> {
  await data.ensureMonth(userId, month)
  const config = await data.budgetConfig(userId, month)
  if (!config) return null
  const [totals, categories] = await Promise.all([
    data.monthlyTotals(userId, month),
    data.categories(userId),
  ])
  const byId = new Map(categories.map((c) => [c.id, c]))
  return budgetTicket(config, totals, month, fixedCategoryIds(byId, config), today)
}

/**
 * Te costó of a date range: confirmed expenses minus confirmed refunds.
 * Paying a debt without a movement ("Pago de deuda") does not count, like in
 * monthly_totals. Of a payment with parts (docs/pagos-plan.md) only the refund
 * lowers the cost: neither what is left over nor its "Cobro de deuda" does.
 */
export async function rangeCost(
  data: NotifyData,
  userId: string,
  from: string,
  to: string,
): Promise<number> {
  const [rows, categories] = await Promise.all([
    data.confirmedTransactions(userId, from, to),
    data.categories(userId),
  ])
  const refundIds = new Set(categories.filter((c) => c.is_refund).map((c) => c.id))
  const outsideIds = new Set(categories.filter((c) => c.role === 'debt_settlement').map((c) => c.id))
  let cost = 0
  for (const t of rows) {
    if (t.category_id && outsideIds.has(t.category_id)) continue
    if (t.type === 'expense') cost += t.amount_cents ?? 0
    else if (t.type === 'income' && t.category_id && refundIds.has(t.category_id)) {
      const parts = (t.income_parts ?? []).reduce((sum, p) => sum + p.amount_cents, 0)
      cost -= (t.amount_cents ?? 0) - parts
    }
  }
  return cost
}

async function runJob(
  job: DueJob,
  ctx: { data: NotifyData; store: PushStore; sender: PushSender; userId: string; today: string },
  cards: Map<string, CardAccount>,
): Promise<SendResult> {
  const { data, store, sender, userId, today } = ctx

  switch (job.kind) {
    case 'budget': {
      const ticket = await monthTicket(data, userId, job.month, today)
      if (!ticket || ticket.budgetCents <= 0 || ticket.level === 'ok') {
        return { status: 'nothing_to_send' }
      }
      const over = ticket.level === 'over'
      return sendToUser(store, sender, {
        userId,
        kind: 'budget',
        build: (hide) => budgetMessage(ticket.level as 'warning' | 'over', job.month, ticket, hide),
        // Reaching 100 % also settles the 80 % notice: only one goes out.
        claims: over
          ? [
              { kind: 'budget_100', periodKey: job.month },
              { kind: 'budget_80', periodKey: job.month },
            ]
          : [{ kind: 'budget_80', periodKey: job.month }],
      })
    }

    case 'month_start': {
      const ticket = await monthTicket(data, userId, job.month, today)
      if (!ticket || ticket.budgetCents <= 0) return { status: 'nothing_to_send' }
      return sendToUser(store, sender, {
        userId,
        kind: 'month_start',
        build: (hide) => monthStartMessage(job.month, ticket.budgetCents, hide),
        claims: [{ kind: 'month_start', periodKey: job.month }],
      })
    }

    case 'weekly': {
      const [cost, ticket] = await Promise.all([
        rangeCost(data, userId, job.weekStart, job.weekEnd),
        monthTicket(data, userId, today.slice(0, 7), today),
      ])
      return sendToUser(store, sender, {
        userId,
        kind: 'weekly',
        build: (hide) => weeklyMessage(cost, ticket && ticket.budgetCents > 0 ? ticket : null, hide),
        claims: [{ kind: 'weekly', periodKey: job.weekEnd }],
      })
    }

    case 'card_cut': {
      const card = cards.get(job.accountId)!
      const period = creditPeriod(today, job.statementDay)
      const rows = await data.confirmedTransactions(userId, period.start, period.end, card.id)
      const charges = creditPeriodCharges(rows, card.id, period)
      return sendToUser(store, sender, {
        userId,
        kind: 'card',
        build: (hide) => cardCutMessage(card.id, card.name, charges, hide),
        claims: [{ kind: 'card_cut', periodKey: `${card.id}:${job.cutDate}` }],
      })
    }

    case 'card_payment': {
      const card = cards.get(job.accountId)!
      // The day after the cut, the previous period is the statement just closed.
      const period = previousCreditPeriod(today, job.statementDay)
      const rows = await data.confirmedTransactions(userId, period.start, period.end, card.id)
      const statement = creditPeriodCharges(rows, card.id, period)
      return sendToUser(store, sender, {
        userId,
        kind: 'card',
        // Nothing to pay: no reminder.
        build: (hide) => (statement > 0 ? cardPaymentMessage(card.id, card.name, statement, hide) : null),
        claims: [{ kind: 'card_payment', periodKey: `${card.id}:${job.cutDate}` }],
      })
    }
  }
}

/** One hourly run: every due job for every user with devices. Errors stay per job. */
export async function runScheduled(
  data: NotifyData,
  store: PushStore,
  sender: PushSender,
  instant: Date,
): Promise<JobOutcome[]> {
  const now = mexicoCityTime(instant)
  const outcomes: JobOutcome[] = []
  for (const userId of await data.usersWithDevices()) {
    let cards: CardAccount[]
    try {
      cards = await data.creditCards(userId)
    } catch (error) {
      outcomes.push({ userId, job: 'card_cut', error: errorText(error) })
      cards = []
    }
    const byId = new Map(cards.map((c) => [c.id, c]))
    const jobs = dueJobs(
      now,
      cards.map((c) => ({ accountId: c.id, statementDay: c.statementDay })),
    )
    for (const job of jobs) {
      try {
        const result = await runJob(job, { data, store, sender, userId, today: now.date }, byId)
        outcomes.push({ userId, job: job.kind, result })
      } catch (error) {
        outcomes.push({ userId, job: job.kind, error: errorText(error) })
      }
    }
  }
  return outcomes
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String((error as { message: unknown }).message)
  }
  return String(error)
}
