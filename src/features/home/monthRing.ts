import { percentUsed, type BudgetTicket } from '../../lib/budget'
import { daysInMonth, monthOf } from '../../lib/dates'
import { formatCents, formatWholeCents } from '../../lib/money'
import { budgetHero } from '../budget/budgetText'
import { monthLabel } from '../transactions/budgetMonth'

/** The ticket fields the ring reads; a full BudgetTicket has them. */
export type RingTicket = Pick<
  BudgetTicket,
  'costCents' | 'budgetCents' | 'overCents' | 'leftCents' | 'perDayCents' | 'daysLeft'
>

export type Tone = 'over' | 'under' | null

export interface RingTile {
  label: string
  value: string
  /** over: coral; under: accent; null: normal text. */
  tone: Tone
}

/** How a month that is over ended: under the budget or past it. */
export interface MonthResult {
  /** "Ahorraste" (budget − cost) or "Te pasaste" (cost − budget). */
  label: 'Ahorraste' | 'Te pasaste'
  cents: number
  over: boolean
}

export interface MonthRing {
  /** "Diciembre · día 17 de 31"; just the month once it is over. */
  caption: string
  /** First lap, 0–1: what the month cost against the budget. */
  first: number
  /** Second lap, 0–1: what passed the budget; full from 200 %. */
  second: number
  /** Cost passed the budget: the first lap goes gray, the amount coral. */
  over: boolean
  /** Where the ideal pace is today, 0–1 around the ring; null without one. */
  paceFraction: number | null
  /** "Te pasaste por" / "Te quedan" / "Con los fijos por pagar te faltan". */
  centerLabel: string
  amountCents: number
  /** "105% del presupuesto" or "$733.33 por día"; null when there is nothing to say. */
  centerDetail: string | null
  /** The final result of a past month; null while the month runs. */
  result: MonthResult | null
  /** Te costó, Presupuesto and Vs. ritmo (Ahorraste / Te pasaste in a past month). */
  tiles: [RingTile, RingTile, RingTile]
  /** The whole card for screen readers. */
  ariaLabel: string
}

const MINUS = '−'

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

/** Whole pesos of a signed amount, without the sign. */
function wholePesos(cents: number): number {
  return Math.round(Math.abs(cents) / 100)
}

/**
 * Everything the month ring draws, from the same budget ticket as the
 * Budget screen. `today` decides the day of the month and whether the month
 * is over (then there is no pace).
 */
export function monthRing(ticket: RingTicket, month: string, today: string): MonthRing {
  const { costCents, budgetCents } = ticket
  const [year, month1] = month.split('-').map(Number)
  const days = daysInMonth(year, month1)
  const todayMonth = monthOf(today)
  const isPast = month < todayMonth
  const day = isPast ? days : month === todayMonth ? Number(today.slice(8, 10)) : 0
  const name = capitalize(monthLabel(month))
  const hasBudget = budgetCents > 0

  const ratio = hasBudget ? costCents / budgetCents : 0
  const first = clamp01(ratio)
  const second = clamp01(ratio - 1)
  const over = ticket.overCents > 0
  // Past the budget it rounds up, so it never says 100 % once you passed it.
  const percent =
    over && hasBudget
      ? Math.ceil((costCents * 100) / budgetCents)
      : percentUsed(Math.max(0, costCents), budgetCents)

  const hero = budgetHero(ticket)
  let centerDetail: string | null
  if (!hasBudget) centerDetail = `Puedes gastar ${formatWholeCents(0)} este mes`
  else if (over || isPast) centerDetail = `${percent}% del presupuesto`
  else if (hero.detail) centerDetail = `${formatCents(ticket.perDayCents)} por día`
  else centerDetail = null

  const paceCents = hasBudget && !isPast ? Math.round((budgetCents * day) / days) : null
  const paceFraction = paceCents === null ? null : day / days

  const result = isPast ? monthResult(ticket) : null

  let third: RingTile
  let thirdSpoken: string | null
  if (result) {
    third = {
      label: result.label,
      value: formatWholeCents(result.cents),
      tone: result.over ? 'over' : 'under',
    }
    thirdSpoken = `${third.label.toLowerCase()} ${third.value}`
  } else if (paceCents === null) {
    third = { label: 'Vs. ritmo', value: '—', tone: null }
    thirdSpoken = null
  } else {
    const diff = costCents - paceCents
    const pesos = wholePesos(diff)
    const amount = formatWholeCents(pesos * 100)
    if (pesos === 0) {
      third = { label: 'Vs. ritmo', value: amount, tone: null }
      thirdSpoken = 'vas justo en el ritmo de hoy'
    } else if (diff > 0) {
      third = { label: 'Vs. ritmo', value: `+${amount}`, tone: 'over' }
      thirdSpoken = `vas ${amount} arriba del ritmo de hoy`
    } else {
      third = { label: 'Vs. ritmo', value: `${MINUS}${amount}`, tone: 'under' }
      thirdSpoken = `vas ${amount} abajo del ritmo de hoy`
    }
  }

  const spoken = [
    name,
    `${hero.label.charAt(0).toLowerCase()}${hero.label.slice(1)} ${formatCents(hero.amountCents)}`,
  ]
  if (hasBudget && (over || isPast)) spoken.push(`gastaste ${percent}% del presupuesto`)
  else if (centerDetail) spoken.push(centerDetail.charAt(0).toLowerCase() + centerDetail.slice(1))
  if (thirdSpoken) spoken.push(thirdSpoken)

  return {
    caption: isPast ? name : `${name} · día ${day} de ${days}`,
    first,
    second,
    over,
    paceFraction,
    centerLabel: hero.label,
    amountCents: hero.amountCents,
    centerDetail,
    result,
    tiles: [
      { label: 'Te costó', value: formatWholeCents(costCents), tone: null },
      { label: 'Presupuesto', value: formatWholeCents(budgetCents), tone: null },
      third,
    ],
    ariaLabel: spoken.join(', '),
  }
}

/** The final result of a month: what was left of the budget, or by how much it was passed. */
export function monthResult(ticket: Pick<RingTicket, 'costCents' | 'budgetCents'>): MonthResult {
  const diff = ticket.budgetCents - ticket.costCents
  return diff >= 0
    ? { label: 'Ahorraste', cents: diff, over: false }
    : { label: 'Te pasaste', cents: -diff, over: true }
}
