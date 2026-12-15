import type { BudgetTicket } from '../../lib/budget'
import { addDays, creditPeriod, formatShortDate } from '../../lib/dates'
import { formatCents } from '../../lib/money'
import type { Account } from '../../lib/types'
import { budgetHero, type BudgetHero } from '../budget/budgetText'
import { monthLabel } from '../transactions/budgetMonth'

export type HomeHero = BudgetHero

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** Big number at the top of Home: "Diciembre · te quedan" and the budget hero. */
export function homeHero(ticket: BudgetTicket, month: string): HomeHero {
  const hero = budgetHero(ticket)
  const label = hero.label.charAt(0).toLowerCase() + hero.label.slice(1)
  return { ...hero, label: `${capitalize(monthLabel(month))} · ${label}` }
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
