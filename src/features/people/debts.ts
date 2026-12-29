// Debts with people: pure helpers shared by the people screens, the quick
// entry form and the review inbox. Amounts are integer cents.
//
// Every debt has a class that decides how a movement pays it (the database
// checks the same rules, see the people_and_debts migration):
//   refund          someone owes part of an expense of yours (a share, or a
//                   loan in "Préstamos"): an income in a refund category, split
//                   to the expense's category
//   settlement      someone owes you money noted without a movement: an income
//                   in "Cobro de deuda", which does not count in the budget
//   i_owe_expense   you owe "un gasto mío": an expense in its category
//   i_owe_borrowed  you owe "me prestaron dinero": an expense in "Pago de
//                   deuda", which does not count in the budget
// An income may pay debts of both of its classes at once, each part by its own
// rule (see personPayment.ts); an expense pays debts of one class only.

import { formatCents } from '../../lib/money'
import type {
  Category,
  DebtBalance,
  DebtDirection,
  Person,
  PersonSender,
  RefundSplit,
  ReviewTransaction,
} from '../../lib/types'

export type DebtClass = 'refund' | 'settlement' | 'i_owe_expense' | 'i_owe_borrowed'

/** The fields of a debt that decide its class. */
type ClassFields = Pick<DebtBalance, 'direction' | 'transaction_id' | 'i_owe_kind'>

export function debtClass(debt: ClassFields): DebtClass {
  if (debt.direction === 'owed_to_me') return debt.transaction_id ? 'refund' : 'settlement'
  return debt.i_owe_kind === 'borrowed' ? 'i_owe_borrowed' : 'i_owe_expense'
}

/** The debts one movement can pay together: everything owed to you, or one class of what you owe. */
export type PaymentKind = 'owed' | 'i_owe_expense' | 'i_owe_borrowed'

export function paymentKind(debt: ClassFields): PaymentKind {
  const cls = debtClass(debt)
  return cls === 'refund' || cls === 'settlement' ? 'owed' : cls
}

/** The debt direction a movement type can pay. */
export function directionFor(type: 'income' | 'expense'): DebtDirection {
  return type === 'income' ? 'owed_to_me' : 'i_owe'
}

/** Oldest first: by date, then by when it was noted. */
export function byAge(a: DebtBalance, b: DebtBalance): number {
  return a.occurred_on.localeCompare(b.occurred_on) || a.created_at.localeCompare(b.created_at)
}

export interface Allocation {
  debtId: string
  amountCents: number
}

export interface AllocationResult {
  allocations: Allocation[]
  /** Part of the amount no debt took (the debts were paid off first). */
  leftCents: number
}

/**
 * Spreads a payment over debts, oldest first, without paying any debt more
 * than what is pending. The debts should share a kind.
 */
export function allocatePayment(amountCents: number, debts: DebtBalance[]): AllocationResult {
  let left = Math.max(0, amountCents)
  const allocations: Allocation[] = []
  for (const debt of [...debts].sort(byAge)) {
    if (left <= 0) break
    const take = Math.min(left, debt.pending_cents)
    if (take <= 0) continue
    allocations.push({ debtId: debt.id, amountCents: take })
    left -= take
  }
  return { allocations, leftCents: left }
}

export interface PaymentOption {
  kind: PaymentKind
  /** Open debts of the person of this kind, oldest first. */
  debts: DebtBalance[]
  pendingCents: number
}

/**
 * What a movement of this type could pay to a person: one option per kind
 * with open debts, the kind of the oldest open debt first.
 */
export function paymentOptions(
  debts: DebtBalance[],
  personId: string,
  type: 'income' | 'expense',
): PaymentOption[] {
  const direction = directionFor(type)
  const open = debts
    .filter((d) => d.person_id === personId && d.direction === direction && d.pending_cents > 0)
    .sort(byAge)
  const options = new Map<PaymentKind, PaymentOption>()
  for (const debt of open) {
    const kind = paymentKind(debt)
    const option = options.get(kind) ?? { kind, debts: [], pendingCents: 0 }
    option.debts.push(debt)
    option.pendingCents += debt.pending_cents
    options.set(kind, option)
  }
  return [...options.values()]
}

/** The category of the movement that pays a class (null if none is set up). */
export function paymentCategoryId(
  cls: DebtClass,
  debts: DebtBalance[],
  categories: Category[],
): string | null {
  switch (cls) {
    case 'refund':
      return (
        categories.find((c) => c.kind === 'income' && c.is_refund && !c.archived)?.id ??
        categories.find((c) => c.kind === 'income' && c.is_refund)?.id ??
        null
      )
    case 'settlement':
      return categories.find((c) => c.kind === 'income' && c.role === 'debt_settlement')?.id ?? null
    case 'i_owe_borrowed':
      return categories.find((c) => c.kind === 'expense' && c.role === 'debt_settlement')?.id ?? null
    case 'i_owe_expense':
      return [...debts].sort(byAge)[0]?.category_id ?? null
  }
}

/** Categories a payment of this class may use (the database checks the same). */
export function categoryFitsClass(cls: DebtClass, category: Category | undefined): boolean {
  if (!category) return false
  switch (cls) {
    case 'refund':
      return category.kind === 'income' && category.is_refund
    case 'settlement':
      return category.kind === 'income' && category.role === 'debt_settlement'
    case 'i_owe_expense':
      return category.kind === 'expense' && category.role === null
    case 'i_owe_borrowed':
      return category.kind === 'expense' && category.role === 'debt_settlement'
  }
}

/**
 * The refund splits a refund-class payment brings: each part goes to the
 * category of the expense it pays back.
 */
export function debtSplits(allocations: Allocation[], debts: DebtBalance[]): RefundSplit[] {
  const byId = new Map(debts.map((d) => [d.id, d]))
  const splits: RefundSplit[] = []
  for (const a of allocations) {
    const categoryId = byId.get(a.debtId)?.transaction_category_id
    if (!categoryId) continue
    splits.push({ category_id: categoryId, amount_cents: a.amountCents })
  }
  return addSplits([], splits)
}

/** a + b, one entry per category. */
export function addSplits(a: RefundSplit[], b: RefundSplit[]): RefundSplit[] {
  const sums = new Map<string, number>()
  for (const s of [...a, ...b]) sums.set(s.category_id, (sums.get(s.category_id) ?? 0) + s.amount_cents)
  return [...sums].map(([category_id, amount_cents]) => ({ category_id, amount_cents }))
}

/** a − b, one entry per category; categories that reach zero or less are dropped. */
export function removeSplits(a: RefundSplit[], b: RefundSplit[]): RefundSplit[] {
  const minus = new Map<string, number>()
  for (const s of b) minus.set(s.category_id, (minus.get(s.category_id) ?? 0) + s.amount_cents)
  return addSplits([], a)
    .map((s) => ({ ...s, amount_cents: s.amount_cents - (minus.get(s.category_id) ?? 0) }))
    .filter((s) => s.amount_cents > 0)
}

/**
 * Splits an expense between you and `people` others in equal parts; the
 * cents that do not divide evenly stay with you. Returns each person's part.
 */
export function splitEqually(totalCents: number, people: number): number[] {
  if (people <= 0 || totalCents <= 0) return []
  const part = Math.floor(totalCents / (people + 1))
  return Array.from({ length: people }, () => part)
}

export interface BalanceSummary {
  /** "Te debe $X", "Le debes $X" or "Están a mano". */
  title: string
  /** Both sides when there are both: "Te debe $X · le debes $Y". */
  detail: string | null
  /** owed − owe: positive when the person owes you on balance. */
  netCents: number
}

export function personSummary(b: { owed_to_me_cents: number; i_owe_cents: number }): BalanceSummary {
  const netCents = b.owed_to_me_cents - b.i_owe_cents
  const title =
    netCents > 0
      ? `Te debe ${formatCents(netCents)}`
      : netCents < 0
        ? `Le debes ${formatCents(-netCents)}`
        : 'Están a mano'
  const detail =
    b.owed_to_me_cents > 0 && b.i_owe_cents > 0
      ? `Te debe ${formatCents(b.owed_to_me_cents)} · le debes ${formatCents(b.i_owe_cents)}`
      : null
  return { title, detail, netCents }
}

/** The key a sender is remembered by (same as the database). */
export function senderKey(merchant: string | null | undefined): string | null {
  const key = merchant?.trim().toLowerCase()
  return key ? key : null
}

const pendingTotal = (debts: DebtBalance[]) => debts.reduce((sum, d) => sum + d.pending_cents, 0)

function byClass(debts: DebtBalance[]): DebtBalance[][] {
  const groups = new Map<DebtClass, DebtBalance[]>()
  for (const d of debts) groups.set(debtClass(d), [...(groups.get(debtClass(d)) ?? []), d])
  return [...groups.values()]
}

export interface PaymentSuggestion {
  person: Person
  kind: PaymentKind
  allocations: Allocation[]
  /** What the person owes (or you owe them) of that kind before this payment. */
  pendingCents: number
  /** What the movement brings on top of those debts. */
  leftCents: number
  reason: 'sender' | 'amount'
}

/**
 * "¿Es el pago de {nombre}?": a movement in review that looks like the payment of
 * an open debt, because its sender is remembered for a person with open debts
 * (any amount), or because its amount is exactly what one debt, everything a
 * person owes, or everything of one class, still has pending.
 */
export function paymentSuggestion(
  tx: Pick<ReviewTransaction, 'type' | 'amount_cents' | 'merchant'>,
  openDebts: DebtBalance[],
  senders: PersonSender[],
  people: Person[],
): PaymentSuggestion | null {
  if (tx.type === 'transfer' || !tx.amount_cents || tx.amount_cents <= 0) return null
  const amount = tx.amount_cents
  const peopleById = new Map(people.map((p) => [p.id, p]))
  const suggest = (
    personId: string,
    option: PaymentOption,
    reason: PaymentSuggestion['reason'],
    allocations = allocatePayment(amount, option.debts).allocations,
  ): PaymentSuggestion | null => {
    const person = peopleById.get(personId)
    if (!person) return null
    const paid = allocations.reduce((sum, a) => sum + a.amountCents, 0)
    return {
      person,
      kind: option.kind,
      allocations,
      pendingCents: option.pendingCents,
      leftCents: amount - paid,
      reason,
    }
  }

  const key = senderKey(tx.merchant)
  const remembered = key ? senders.find((s) => s.sender_key === key) : undefined
  if (remembered) {
    const [first] = paymentOptions(openDebts, remembered.person_id, tx.type)
    if (first) return suggest(remembered.person_id, first, 'sender')
  }

  const direction = directionFor(tx.type)
  const open = openDebts
    .filter((d) => d.direction === direction && d.pending_cents > 0)
    .sort(byAge)

  const exact = open.find((d) => d.pending_cents === amount)
  if (exact) {
    const option = paymentOptions(openDebts, exact.person_id, tx.type).find(
      (o) => o.kind === paymentKind(exact),
    )
    if (option) {
      return suggest(exact.person_id, option, 'amount', [{ debtId: exact.id, amountCents: amount }])
    }
  }

  for (const personId of new Set(open.map((d) => d.person_id))) {
    for (const option of paymentOptions(openDebts, personId, tx.type)) {
      const groups = [option.debts, ...byClass(option.debts)]
      const group = groups.find((debts) => pendingTotal(debts) === amount)
      if (group) {
        return suggest(personId, option, 'amount', allocatePayment(amount, group).allocations)
      }
    }
  }

  return null
}
