// The debt parts of the quick entry form: who owes part of an expense
// (shares) and which debts a movement pays. Pure helpers, tested apart.

import type { PaymentInput, ShareInput } from '../../data/people'
import { centsToInput, formatCents, parseAmountToCents } from '../../lib/money'
import type { Category, DebtBalance, DebtPayment } from '../../lib/types'
import {
  allocatePayment,
  paymentCategoryId,
  paymentKind,
  paymentOptions,
  type AllocationResult,
  type PaymentKind,
  type PaymentOption,
} from './debts'

/** One editable row of "¿Alguien te debe parte?". */
export interface ShareRow {
  personId: string
  amount: string
  /** Already paid back: the row cannot go below it nor be removed. */
  paidCents: number
  /** Owes the whole expense ("Le presté"): follows the amount until edited. */
  full?: boolean
}

export function shareRowsFromDb(shares: DebtBalance[]): ShareRow[] {
  return shares.map((s) => ({
    personId: s.person_id,
    amount: centsToInput(s.amount_cents),
    paidCents: s.paid_cents,
  }))
}

/** The amount a row stands for right now (null when it is not valid). */
export function shareCents(row: ShareRow, totalCents: number | null): number | null {
  if (row.full) return totalCents
  return parseAmountToCents(row.amount)
}

/** What the people owe, adding the rows with a valid amount. */
export function sharesSum(rows: ShareRow[], totalCents: number | null): number {
  return rows.reduce((sum, r) => sum + (shareCents(r, totalCents) ?? 0), 0)
}

export type SharesResult = { shares: ShareInput[] } | { error: string }

/** Validates the rows against the expense; rows left completely empty are dropped. */
export function sharesToDb(rows: ShareRow[], totalCents: number): SharesResult {
  const shares: ShareInput[] = []
  const seen = new Set<string>()
  for (const row of rows) {
    if (!row.personId && !row.amount.trim() && !row.full) continue
    if (!row.personId) return { error: 'Elige a la persona de cada parte.' }
    const cents = shareCents(row, totalCents)
    if (!cents || cents <= 0) return { error: 'Cada parte necesita un monto mayor a cero.' }
    if (seen.has(row.personId)) return { error: 'Repetiste a una persona.' }
    if (cents < row.paidCents) {
      return {
        error: `Una parte no puede ser menor que lo que ya te pagaron (${formatCents(row.paidCents)}).`,
      }
    }
    seen.add(row.personId)
    shares.push({ person_id: row.personId, amount_cents: cents })
  }
  const total = shares.reduce((sum, s) => sum + s.amount_cents, 0)
  if (total > totalCents) {
    return { error: `Lo que te deben pasa del gasto por ${formatCents(total - totalCents)}.` }
  }
  return { shares }
}

/**
 * The debts a movement could pay when editing it: the open ones plus those it
 * already pays, with what it paid them given back (the save replaces it).
 */
export function candidateDebts(
  openDebts: DebtBalance[],
  ownPaidDebts: DebtBalance[],
  ownPayments: DebtPayment[],
): DebtBalance[] {
  const own = new Map<string, number>()
  for (const p of ownPayments) own.set(p.debt_id, (own.get(p.debt_id) ?? 0) + p.amount_cents)
  const byId = new Map<string, DebtBalance>()
  for (const d of [...openDebts, ...ownPaidDebts]) byId.set(d.id, d)
  return [...byId.values()].map((d) => {
    const back = own.get(d.id) ?? 0
    return back ? { ...d, paid_cents: d.paid_cents - back, pending_cents: d.pending_cents + back } : d
  })
}

/** Who and which kind of debt a movement pays. */
export interface PaymentChoice {
  personId: string
  kind: PaymentKind
}

/** The choice a movement being edited already has (its first paid debt). */
export function paymentChoiceFromDb(
  ownPaidDebts: DebtBalance[],
  ownPayments: DebtPayment[],
): PaymentChoice | null {
  const debt = ownPaidDebts.find((d) => ownPayments.some((p) => p.debt_id === d.id))
  return debt ? { personId: debt.person_id, kind: paymentKind(debt) } : null
}

export interface PaymentPlan extends AllocationResult {
  option: PaymentOption
}

/** How an amount pays the chosen person's debts of the chosen kind, oldest first. */
export function paymentPlan(
  choice: PaymentChoice | null,
  candidates: DebtBalance[],
  type: 'income' | 'expense',
  amountCents: number | null,
): PaymentPlan | null {
  if (!choice) return null
  const option = paymentOptions(candidates, choice.personId, type).find((o) => o.kind === choice.kind)
  if (!option) return null
  return { option, ...allocatePayment(amountCents ?? 0, option.debts) }
}

export function paymentsToDb(plan: Pick<PaymentPlan, 'allocations'>): PaymentInput[] {
  return plan.allocations.map((a) => ({ debt_id: a.debtId, amount_cents: a.amountCents }))
}

/** How a person screen opens the quick entry. */
export type EntryPrefill =
  /** "Le presté": an expense in "Préstamos" that the person owes in full. */
  | { kind: 'loan'; personId: string }
  /** "Te pagó" (income) or "Le pagaste" (expense): a payment of their debts. */
  | { kind: 'payment'; personId: string; type: 'income' | 'expense' }
  /**
   * "Ligar un cargo": an expense already saved, opened for editing with
   * "¿Alguien te debe parte?" open and a row for the person.
   */
  | { kind: 'share'; personId: string }

/** What the form starts with for a prefill. */
export interface FormPrefill {
  type: 'income' | 'expense'
  categoryId: string | null
  shares: ShareRow[]
  payment: PaymentChoice | null
}

export function resolvePrefill(
  prefill: EntryPrefill,
  categories: Category[],
  openDebts: DebtBalance[],
): FormPrefill {
  if (prefill.kind === 'share') {
    return {
      type: 'expense',
      categoryId: null,
      shares: [{ personId: prefill.personId, amount: '', paidCents: 0 }],
      payment: null,
    }
  }
  if (prefill.kind === 'loan') {
    return {
      type: 'expense',
      categoryId: categories.find((c) => c.kind === 'expense' && c.role === 'loans')?.id ?? null,
      shares: [{ personId: prefill.personId, amount: '', paidCents: 0, full: true }],
      payment: null,
    }
  }
  const [first] = paymentOptions(openDebts, prefill.personId, prefill.type)
  return {
    type: prefill.type,
    // What an income pays decides its category (incomePaymentFields).
    categoryId:
      first && first.kind !== 'owed' ? paymentCategoryId(first.kind, first.debts, categories) : null,
    shares: [],
    payment: first ? { personId: prefill.personId, kind: first.kind } : null,
  }
}
