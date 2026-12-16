// When each automatic notification is due. The notify function runs every
// hour (pg_cron works in UTC); this decides, in Mexico City time, what that
// run should send. Each notification has a window until 21:59 of its day so a
// failed run is retried the next hour; notification_log keeps it from
// repeating. Nothing automatic goes out between 22:00 and 8:00.

import { addDays, monthOf } from '../dates.ts'

export const TIME_ZONE = 'America/Mexico_City'

export interface LocalTime {
  /** "YYYY-MM-DD" in Mexico City. */
  date: string
  /** 0–23 in Mexico City. */
  hour: number
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number
}

const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
  weekday: 'short',
})

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** The date, hour and weekday in Mexico City at an instant. */
export function mexicoCityTime(instant: Date): LocalTime {
  const parts = Object.fromEntries(
    partsFormatter.formatToParts(instant).map((p) => [p.type, p.value]),
  )
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour) % 24,
    weekday: WEEKDAYS.indexOf(parts.weekday),
  }
}

/** Last hour (inclusive) anything automatic is sent. */
export const LAST_HOUR = 21
export const BUDGET_FROM = 8
export const CARD_CUT_FROM = 19
export const CARD_PAYMENT_FROM = 9
export const MONTH_START_FROM = 9
export const WEEKLY_FROM = 18

function daysInMonth(date: string): number {
  const [y, m] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

/** True when `date` is the statement (cut) date: short months cut on their last day. */
export function isCutDate(date: string, statementDay: number): boolean {
  const day = Number(date.slice(8, 10))
  return day === Math.min(statementDay, daysInMonth(date))
}

export interface CardRef {
  accountId: string
  statementDay: number
}

export type DueJob =
  | { kind: 'budget'; month: string }
  | { kind: 'month_start'; month: string }
  | { kind: 'weekly'; weekStart: string; weekEnd: string }
  | { kind: 'card_cut'; accountId: string; statementDay: number; cutDate: string }
  | { kind: 'card_payment'; accountId: string; statementDay: number; cutDate: string }

const within = (hour: number, from: number) => hour >= from && hour <= LAST_HOUR

/** Everything that may go out at this Mexico City time. */
export function dueJobs(now: LocalTime, cards: CardRef[]): DueJob[] {
  const jobs: DueJob[] = []
  const month = monthOf(now.date)

  if (now.date.endsWith('-01') && within(now.hour, MONTH_START_FROM)) {
    jobs.push({ kind: 'month_start', month })
  }
  if (within(now.hour, BUDGET_FROM)) jobs.push({ kind: 'budget', month })
  if (now.weekday === 0 && within(now.hour, WEEKLY_FROM)) {
    jobs.push({ kind: 'weekly', weekStart: addDays(now.date, -6), weekEnd: now.date })
  }

  const tomorrow = addDays(now.date, 1)
  const yesterday = addDays(now.date, -1)
  for (const card of cards) {
    if (isCutDate(tomorrow, card.statementDay) && within(now.hour, CARD_CUT_FROM)) {
      jobs.push({ kind: 'card_cut', ...card, cutDate: tomorrow })
    }
    if (isCutDate(yesterday, card.statementDay) && within(now.hour, CARD_PAYMENT_FROM)) {
      jobs.push({ kind: 'card_payment', ...card, cutDate: yesterday })
    }
  }
  return jobs
}
