import type { BudgetTicket } from '../../lib/budget'
import { addDays, creditPeriod, formatShortDate } from '../../lib/dates'
import { formatCents } from '../../lib/money'
import { ACCOUNT_TYPE_LABELS, type Account } from '../../lib/types'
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

export interface CardText {
  /** "Crédito", "Débito" or "Efectivo" (shown in capitals). */
  kind: string
  /** "Por pagar" / "A favor" on a card, "Disponible" on the rest. */
  label: string
  amount: string
  /** First card number ending, if any. */
  lastFour: string | null
  /** Whole card for screen readers. */
  ariaLabel: string
}

/** Texts of an account card in the Home carousel and the account detail. */
export function cardText(
  account: Pick<Account, 'type' | 'name' | 'last_four'>,
  balance: number | undefined,
): CardText {
  const isCredit = account.type === 'credit'
  let label = 'Disponible'
  if (isCredit) label = balance !== undefined && balance < 0 ? 'A favor' : 'Por pagar'
  const amount = balance === undefined ? '…' : formatCents(isCredit ? Math.abs(balance) : balance)
  const kind = ACCOUNT_TYPE_LABELS[account.type]
  const lastFour = account.last_four[0] ?? null
  return {
    kind,
    label,
    amount,
    lastFour,
    ariaLabel: `${account.name}, ${kind.toLowerCase()}${lastFour ? ` terminación ${lastFour}` : ''}. ${label} ${amount}`,
  }
}

/**
 * Account named after "Recientes · ": its type ("Crédito") when no other
 * active account shares it, else its name.
 */
export function recentLabel(
  account: Pick<Account, 'id' | 'type' | 'name'>,
  accounts: Pick<Account, 'id' | 'type'>[],
): string {
  const shared = accounts.some((a) => a.id !== account.id && a.type === account.type)
  return shared ? account.name : ACCOUNT_TYPE_LABELS[account.type]
}
