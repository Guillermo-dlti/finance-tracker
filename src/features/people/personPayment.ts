// A payment from a person who owes you: how it spreads over their debts, by
// itself or by hand, and what the movement stores (docs/pagos-plan.md). Each
// part follows the rule its kind of debt already had:
//   part of an expense     a refund to the category of that expense
//   debt without movement  "Cobro de deuda", outside the budget
//   what is left over      a regular income in the category you choose
// Pure helpers shared by the quick entry form and the review inbox.

import { centsToInput, formatCents, parseAmountToCents } from '../../lib/money'
import type { Category, DebtBalance, DebtPayment, IncomePart, RefundSplit, Transaction } from '../../lib/types'
import { resolveBudgetMonth } from '../transactions/budgetMonth'
import { splitsToDb, type SplitRow } from '../transactions/refundSplits'
import {
  addSplits,
  allocatePayment,
  byAge,
  debtClass,
  debtSplits,
  paymentCategoryId,
  type Allocation,
  type AllocationResult,
} from './debts'

/** What was changed by hand on a debt: left out, or an amount of its own. */
export type DebtEdit = 'off' | { amount: string }
/** Changes by debt id; a debt without one takes what is left, oldest first. */
export type DebtEdits = Readonly<Record<string, DebtEdit>>

export interface SpreadLine {
  debt: DebtBalance
  /** The payment covers (part of) this debt. */
  checked: boolean
  /** The amount as the field shows it. */
  amount: string
  cents: number
}

export interface Spread extends AllocationResult {
  /** Every open debt, oldest first. */
  lines: SpreadLine[]
  /** Why it cannot be saved like this, or null. */
  error: string | null
}

/**
 * Spreads a payment over a person's debts. Amounts typed by hand stay; the
 * other debts take what is left, oldest first; the rest is left over. So the
 * debts plus what is left over always add up to the payment.
 */
export function spreadPayment(
  amountCents: number | null,
  debts: DebtBalance[],
  edits: DebtEdits = {},
): Spread {
  const total = Math.max(0, amountCents ?? 0)
  const sorted = [...debts].sort(byAge)
  const typed = new Map<string, number | null>()
  for (const d of sorted) {
    const edit = edits[d.id]
    if (edit && edit !== 'off') typed.set(d.id, parseAmountToCents(edit.amount))
  }
  const typedTotal = [...typed.values()].reduce<number>((sum, c) => sum + (c ?? 0), 0)
  const automatic = new Map(
    allocatePayment(
      total - typedTotal,
      sorted.filter((d) => !edits[d.id]),
    ).allocations.map((a) => [a.debtId, a.amountCents]),
  )

  const lines = sorted.map((debt): SpreadLine => {
    const edit = edits[debt.id]
    if (edit && edit !== 'off') {
      return { debt, checked: true, amount: edit.amount, cents: typed.get(debt.id) ?? 0 }
    }
    const cents = automatic.get(debt.id) ?? 0
    return { debt, checked: cents > 0, amount: cents > 0 ? centsToInput(cents) : '', cents }
  })
  const allocations = lines
    .filter((l) => l.cents > 0)
    .map((l) => ({ debtId: l.debt.id, amountCents: l.cents }))
  const leftCents = total - allocations.reduce((sum, a) => sum + a.amountCents, 0)

  return { lines, allocations, leftCents, error: spreadError(total, lines, leftCents) }
}

function spreadError(total: number, lines: SpreadLine[], leftCents: number): string | null {
  if (total <= 0) return 'Escribe el monto del pago.'
  if (lines.some((l) => l.checked && l.cents <= 0)) return 'Escribe cuánto va a cada deuda marcada.'
  const over = lines.find((l) => l.cents > l.debt.pending_cents)
  if (over) {
    return `Una deuda recibe ${formatCents(over.cents)} y solo le faltan ${formatCents(over.debt.pending_cents)}.`
  }
  if (leftCents < 0) return `Repartiste ${formatCents(-leftCents)} más que el pago.`
  if (!lines.some((l) => l.checked)) return 'Marca al menos una deuda.'
  return null
}

/**
 * Marks or unmarks a debt. Marking one the money did not reach gives it what
 * it needs, as far as the other typed amounts allow; the automatic ones adjust.
 */
export function toggleDebt(
  amountCents: number | null,
  debts: DebtBalance[],
  edits: DebtEdits,
  debtId: string,
  on: boolean,
): DebtEdits {
  if (!on) return { ...edits, [debtId]: 'off' }
  const { [debtId]: _, ...others } = edits
  const reached = spreadPayment(amountCents, debts, others).allocations.some((a) => a.debtId === debtId)
  if (reached) return others
  const debt = debts.find((d) => d.id === debtId)
  const typed = Object.values(others).reduce(
    (sum, e) => sum + (e === 'off' ? 0 : (parseAmountToCents(e.amount) ?? 0)),
    0,
  )
  const cents = Math.min(debt?.pending_cents ?? 0, (amountCents ?? 0) - typed)
  return { ...others, [debtId]: { amount: cents > 0 ? centsToInput(cents) : '' } }
}

/**
 * The edits that reproduce a given spread: none when it is the automatic one,
 * so it keeps following the amount.
 */
export function editsFor(amountCents: number, debts: DebtBalance[], allocations: Allocation[]): DebtEdits {
  const wanted = new Map(allocations.map((a) => [a.debtId, a.amountCents]))
  const automatic = spreadPayment(amountCents, debts)
  if (automatic.lines.every((l) => l.cents === (wanted.get(l.debt.id) ?? 0))) return {}
  return Object.fromEntries(
    debts.map((d): [string, DebtEdit] => {
      const cents = wanted.get(d.id)
      return [d.id, cents ? { amount: centsToInput(cents) } : 'off']
    }),
  )
}

// ---------------------------------------------------------------------------
// What is left over
// ---------------------------------------------------------------------------

/** Categories what is left over can go to; an archived one only if chosen. */
export function surplusCategories(categories: Category[], chosenId: string | null): Category[] {
  return categories.filter(
    (c) => c.kind === 'income' && c.role === null && (!c.archived || c.id === chosenId),
  )
}

/** "Ingreso" by default: the general income category, or null to have it chosen. */
export function defaultSurplusCategoryId(categories: Category[]): string | null {
  const options = surplusCategories(categories, null).filter((c) => !c.is_refund)
  const named = (pattern: RegExp) => options.find((c) => pattern.test(c.name.trim()))?.id
  return named(/^ingresos?$/i) ?? named(/^otros ingresos?$/i) ?? null
}

export interface SurplusChoice {
  categoryId: string | null
  /** "YYYY-MM", or null for automatic. */
  budgetMonth: string | null
}

/** Where the money left over of a saved payment went (null when there was none). */
export function surplusFromDb(
  t: Pick<Transaction, 'amount_cents' | 'category_id' | 'income_parts'>,
  payments: Pick<DebtPayment, 'amount_cents'>[],
  categories: Category[],
): SurplusChoice | null {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const part = t.income_parts?.find((p) => byId.get(p.category_id)?.role !== 'debt_settlement')
  if (part) {
    return { categoryId: part.category_id, budgetMonth: part.budget_month?.slice(0, 7) ?? null }
  }
  // Left in the refund itself, as "Sin asignar" or split by hand.
  const paid = payments.reduce((sum, p) => sum + p.amount_cents, 0)
  if (t.amount_cents > paid && t.category_id && byId.get(t.category_id)?.is_refund) {
    return { categoryId: t.category_id, budgetMonth: null }
  }
  return null
}

/** What is left over as a part of the income, in its category and month. */
export function surplusPart(
  date: string,
  categoryId: string,
  amountCents: number,
  budgetMonth: string | null,
): IncomePart {
  const month = resolveBudgetMonth(date, false, budgetMonth)
  return {
    category_id: categoryId,
    amount_cents: amountCents,
    ...(month ? { budget_month: month } : {}),
  }
}

// ---------------------------------------------------------------------------
// The movement
// ---------------------------------------------------------------------------

export interface IncomePaymentInput {
  amountCents: number
  date: string
  allocations: Allocation[]
  debts: DebtBalance[]
  categories: Category[]
  /** Refund category to keep when the movement already has one. */
  refundCategoryId?: string | null
  /** "Cuenta para" of the refund ("YYYY-MM"), null for automatic. */
  budgetMonth: string | null
  surplus: SurplusChoice
  /** Only when what is left over is a refund: its split by hand. */
  surplusSplits?: RefundSplit[]
}

export interface IncomePaymentFields {
  category_id: string
  budget_month: string | null
  refund_splits: RefundSplit[]
}

/**
 * The category, refund split and parts of a payment. The movement's own
 * category is the refund when there is any (only there it can be split), else
 * "Cobro de deuda"; whatever does not belong to it goes in a part.
 */
export function incomePaymentFields(
  input: IncomePaymentInput,
): { fields: IncomePaymentFields; parts: IncomePart[] } | { error: string } {
  const { amountCents, date, allocations, debts, categories, surplus } = input
  const byId = new Map(debts.map((d) => [d.id, d]))
  const sum = (list: Allocation[]) => list.reduce((s, a) => s + a.amountCents, 0)
  const refunds = allocations.filter((a) => {
    const debt = byId.get(a.debtId)
    return debt !== undefined && debtClass(debt) === 'refund'
  })
  const refundCents = sum(refunds)
  const settlementCents = sum(allocations) - refundCents
  const leftCents = amountCents - refundCents - settlementCents

  const surplusCategory =
    leftCents > 0 ? categories.find((c) => c.id === surplus.categoryId) : undefined
  if (leftCents > 0 && !surplusCategory) return { error: 'Elige la categoría del sobrante.' }

  const missing = { error: 'Falta la categoría para este pago. Revisa tus categorías.' }
  const settlementId = paymentCategoryId('settlement', [], categories)
  if (settlementCents > 0 && !settlementId) return missing

  let refundId: string | null = null
  if (surplusCategory?.is_refund) refundId = surplusCategory.id
  else if (refundCents > 0) {
    const kept = categories.find((c) => c.id === input.refundCategoryId && c.is_refund)
    refundId = kept?.id ?? paymentCategoryId('refund', [], categories)
    if (!refundId) return missing
  }
  const categoryId = refundId ?? settlementId
  if (!categoryId) return missing

  const parts: IncomePart[] = []
  if (refundId && settlementCents > 0) {
    parts.push({ category_id: settlementId!, amount_cents: settlementCents })
  }
  if (surplusCategory && !surplusCategory.is_refund) {
    parts.push(surplusPart(date, surplusCategory.id, leftCents, surplus.budgetMonth))
  }

  return {
    fields: {
      category_id: categoryId,
      budget_month: refundId ? resolveBudgetMonth(date, true, input.budgetMonth) : null,
      refund_splits: refundId
        ? addSplits(surplusCategory?.is_refund ? (input.surplusSplits ?? []) : [], debtSplits(refunds, debts))
        : [],
    },
    parts,
  }
}

// ---------------------------------------------------------------------------
// What the screens edit
// ---------------------------------------------------------------------------

/** Everything chosen about a payment, apart from its amount and date. */
export interface PersonPaymentDraft {
  personId: string
  edits: DebtEdits
  /** Category of what is left over; undefined is the default one. */
  surplusCategoryId?: string
  surplusMonth: string | null
  /** "Cuenta para" of the refund. */
  refundMonth: string | null
  /** Split by hand of what is left over, when it is a refund. */
  splitRows: SplitRow[]
}

export const newPaymentDraft = (personId: string): PersonPaymentDraft => ({
  personId,
  edits: {},
  surplusMonth: null,
  refundMonth: null,
  splitRows: [],
})

export interface PersonPaymentPlan {
  /** What the person owes, oldest first. */
  debts: DebtBalance[]
  spread: Spread
  surplusCategory: Category | undefined
  result:
    | { fields: IncomePaymentFields; parts: IncomePart[]; allocations: Allocation[] }
    | { error: string }
}

/** Debts a person has pending with you. */
export function debtsOwedBy(debts: DebtBalance[], personId: string): DebtBalance[] {
  return debts
    .filter((d) => d.person_id === personId && d.direction === 'owed_to_me' && d.pending_cents > 0)
    .sort(byAge)
}

/** What a draft means right now: the spread to show and what would be saved. */
export function planPersonPayment(
  draft: PersonPaymentDraft,
  context: {
    amountCents: number | null
    date: string
    candidates: DebtBalance[]
    categories: Category[]
    refundCategoryId?: string | null
  },
): PersonPaymentPlan {
  const { amountCents, date, categories } = context
  const debts = debtsOwedBy(context.candidates, draft.personId)
  const spread = spreadPayment(amountCents, debts, draft.edits)
  const surplusId = draft.surplusCategoryId ?? defaultSurplusCategoryId(categories)
  const surplusCategory = categories.find((c) => c.id === surplusId)
  const plan = { debts, spread, surplusCategory }
  if (spread.error) return { ...plan, result: { error: spread.error } }

  const splitByHand = spread.leftCents > 0 && Boolean(surplusCategory?.is_refund)
  const split = splitByHand ? splitsToDb(draft.splitRows, spread.leftCents) : { splits: [] }
  if ('error' in split) return { ...plan, result: split }
  const built = incomePaymentFields({
    amountCents: amountCents ?? 0,
    date,
    allocations: spread.allocations,
    debts,
    categories,
    refundCategoryId: context.refundCategoryId,
    budgetMonth: draft.refundMonth,
    surplus: { categoryId: surplusCategory?.id ?? null, budgetMonth: draft.surplusMonth },
    surplusSplits: split.splits,
  })
  return { ...plan, result: 'error' in built ? built : { ...built, allocations: spread.allocations } }
}
