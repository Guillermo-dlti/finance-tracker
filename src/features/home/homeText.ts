import { addDays, creditPeriod } from '../../lib/dates'
import { formatCents } from '../../lib/money'
import { ACCOUNT_TYPE_LABELS, type Account } from '../../lib/types'

/** Payment day of a credit card: the day after the current period closes. */
export function paymentDate(today: string, statementDay: number): string {
  return addDays(creditPeriod(today, statementDay).end, 1)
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
  /** "Ocultar saldos" covers it: screen readers hear "saldo oculto". */
  hidden = false,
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
    ariaLabel: `${account.name}, ${kind.toLowerCase()}${lastFour ? ` terminación ${lastFour}` : ''}. ${hidden ? 'Saldo oculto' : `${label} ${amount}`}`,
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
