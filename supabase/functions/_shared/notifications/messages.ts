// Texts of every push notification, in Spanish (Mexico). With "Ocultar montos"
// (hideAmounts) no amount appears: it is left out or replaced by a phrase.

import { formatCents } from '../money.ts'

export type NotificationKind =
  | 'new_review'
  | 'unrecognized_email'
  | 'budget'
  | 'card'
  | 'weekly'
  | 'month_start'
  | 'test'

export interface PushMessage {
  title: string
  body: string
  /** In-app route opened on tap. */
  url: string
  /** Notifications with the same tag replace each other on the device. */
  tag: string
}

const TAP_TO_REVIEW = 'Toca para revisar'

export interface ReviewDraft {
  transactionId: string
  type: 'expense' | 'income' | 'transfer'
  amountCents: number | null
  /** Merchant or counterparty as the bank wrote it. */
  merchant: string | null
  description: string
}

/** An import (email or Shortcut) left a transaction in "Por revisar". */
export function reviewMessage(draft: ReviewDraft, hideAmounts: boolean): PushMessage {
  const base = { url: '/por-revisar', tag: `review-${draft.transactionId}` }
  const who = (draft.merchant ?? draft.description).trim()

  if (draft.type === 'transfer' || draft.amountCents === null) {
    return {
      ...base,
      title: draft.type === 'transfer' ? 'Pago de tarjeta por revisar' : 'Movimiento por revisar',
      body: 'Toca para confirmar el monto',
    }
  }

  const isExpense = draft.type === 'expense'
  const title = isExpense ? 'Nueva compra' : 'Nuevo ingreso'
  const preposition = isExpense ? 'en' : 'de'
  let what: string
  if (hideAmounts) {
    what = who ? `${isExpense ? 'Compra' : 'Ingreso'} ${preposition} ${who}` : ''
  } else {
    what = formatCents(draft.amountCents) + (who ? ` ${preposition} ${who}` : '')
  }
  return { ...base, title, body: what ? `${what} · ${TAP_TO_REVIEW}` : TAP_TO_REVIEW }
}

/** An email the Santander reader did not recognize (or with no matching account). */
export function unrecognizedEmailMessage(messageId: string): PushMessage {
  return {
    title: 'Correo no reconocido',
    body: 'Un correo de Santander no se pudo leer · Toca para verlo',
    url: '/mas/correos',
    tag: `email-${messageId}`,
  }
}

export interface BudgetState {
  /** Te quedan: budget − cost − fixed still to pay; negative if it does not reach. */
  leftCents: number
  perDayCents: number
  /** Te pasaste: cost − budget when positive. */
  overCents: number
}

/** 80 % ('warning') or 100 % ('over') of what you can spend, counting fixed still to pay. */
export function budgetMessage(
  level: 'warning' | 'over',
  month: string,
  state: BudgetState,
  hideAmounts: boolean,
): PushMessage {
  const base = { url: '/presupuesto', tag: `budget-${month}` }
  if (level === 'warning') {
    return {
      ...base,
      title: 'Llevas el 80 % de lo que puedes gastar',
      body: hideAmounts
        ? 'Toca para ver lo que te queda'
        : `Te quedan ${formatCents(Math.max(0, state.leftCents))} · ${formatCents(state.perDayCents)} por día`,
    }
  }
  let body = 'Toca para ver tu presupuesto'
  if (!hideAmounts) {
    body =
      state.overCents > 0
        ? `Te pasaste por ${formatCents(state.overCents)}`
        : `Con los fijos por pagar te pasarías por ${formatCents(Math.max(0, -state.leftCents))}`
  }
  return { ...base, title: 'Te pasaste del presupuesto', body }
}

/** The evening before the statement closes. */
export function cardCutMessage(
  accountId: string,
  accountName: string,
  periodCents: number,
  hideAmounts: boolean,
): PushMessage {
  return {
    title: 'Mañana corta tu tarjeta',
    body: hideAmounts
      ? `${accountName} · toca para ver lo que llevas`
      : `${accountName} · llevas ${formatCents(periodCents)} en este periodo`,
    url: `/cuentas/${accountId}`,
    tag: `card-${accountId}`,
  }
}

/** The day after the statement: what closed is what to pay. */
export function cardPaymentMessage(
  accountId: string,
  accountName: string,
  statementCents: number,
  hideAmounts: boolean,
): PushMessage {
  return {
    title: hideAmounts
      ? 'Hoy toca pagar tu tarjeta'
      : `Hoy toca pagar tu tarjeta · ${formatCents(statementCents)}`,
    body: hideAmounts
      ? `${accountName} · toca para ver el saldo al corte`
      : `${accountName} · saldo al corte`,
    url: `/cuentas/${accountId}`,
    tag: `card-${accountId}`,
  }
}

/** Sunday evening: what the week cost and what is left of the month. */
export function weeklyMessage(
  weekCostCents: number,
  month: BudgetState | null,
  hideAmounts: boolean,
): PushMessage {
  const base = { title: 'Tu semana', url: '/presupuesto', tag: 'weekly' }
  if (hideAmounts) return { ...base, body: 'Toca para ver tu resumen de la semana' }
  const week = `Te costó ${formatCents(weekCostCents)}`
  if (!month) return { ...base, body: `${week} esta semana` }
  let rest: string
  if (month.overCents > 0) rest = `te pasaste por ${formatCents(month.overCents)} este mes`
  else if (month.leftCents < 0) {
    rest = `con los fijos por pagar te pasarías por ${formatCents(-month.leftCents)}`
  } else rest = `te quedan ${formatCents(month.leftCents)} del mes`
  return { ...base, body: `${week} · ${rest}` }
}

const monthNameFormatter = new Intl.DateTimeFormat('es-MX', { month: 'long', timeZone: 'UTC' })

/** "2027-01" → "enero" */
export function monthName(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return monthNameFormatter.format(new Date(Date.UTC(y, m - 1, 15)))
}

/** Day 1: the month's budget is ready. */
export function monthStartMessage(
  month: string,
  budgetCents: number,
  hideAmounts: boolean,
): PushMessage {
  return {
    title: `Tu presupuesto de ${monthName(month)} está listo`,
    body: hideAmounts ? 'Toca para verlo' : `Puedes gastar ${formatCents(budgetCents)}`,
    url: '/presupuesto',
    tag: `month-${month}`,
  }
}

/** "Enviar notificación de prueba". */
export function testMessage(): PushMessage {
  return {
    title: 'Notificación de prueba',
    body: 'Así se verán los avisos de Stack',
    url: '/mas/notificaciones',
    tag: 'test',
  }
}
