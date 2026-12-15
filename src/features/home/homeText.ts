import type { BudgetTicket } from '../../lib/budget'
import { addDays, creditPeriod, formatShortDate } from '../../lib/dates'
import { formatCents } from '../../lib/money'
import type { Account } from '../../lib/types'
import { monthLabel } from '../transactions/budgetMonth'

export interface HomeHero {
  /** "Diciembre · te quedan" */
  label: string
  amountCents: number
  /** Cost passed the budget: the only red number. */
  over: boolean
  /** "$X por día · N días restantes"; null when nothing is left. */
  detail: string | null
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** Big number at the top of Home, from the budget ticket of the month. */
export function homeHero(ticket: BudgetTicket, month: string): HomeHero {
  const name = capitalize(monthLabel(month))
  if (ticket.overCents > 0) {
    return { label: `${name} · te pasaste por`, amountCents: ticket.overCents, over: true, detail: null }
  }
  if (ticket.leftCents < 0) {
    return {
      label: `${name} · con los fijos por pagar te faltan`,
      amountCents: -ticket.leftCents,
      over: false,
      detail: null,
    }
  }
  const days = ticket.daysLeft === 1 ? 'último día' : `${ticket.daysLeft} días restantes`
  return {
    label: `${name} · te quedan`,
    amountCents: ticket.leftCents,
    over: false,
    detail: ticket.leftCents > 0 ? `${formatCents(ticket.perDayCents)} por día · ${days}` : null,
  }
}

/** Payment day of a credit card: the day after the current period closes. */
export function paymentDate(today: string, statementDay: number): string {
  return addDays(creditPeriod(today, statementDay).end, 1)
}

export interface AccountSummary {
  subtitle: string
  value: string
  /** "por pagar" / "a favor" under a credit balance. */
  valueSub?: string
}

/** Texts of an account row in Home: available money, or what a card owes. */
export function accountSummary(
  account: Pick<Account, 'type' | 'statement_day'>,
  balance: number | undefined,
  today: string,
): AccountSummary {
  if (account.type !== 'credit') {
    return { subtitle: 'Disponible', value: balance === undefined ? '…' : formatCents(balance) }
  }
  const subtitle =
    account.statement_day !== null
      ? `Pagas el ${formatShortDate(paymentDate(today, account.statement_day))}`
      : 'Crédito'
  if (balance === undefined) return { subtitle, value: '…' }
  return {
    subtitle,
    value: formatCents(Math.abs(balance)),
    valueSub: balance < 0 ? 'a favor' : 'por pagar',
  }
}
