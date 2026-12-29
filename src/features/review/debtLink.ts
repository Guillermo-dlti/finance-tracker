import type { SaveWithDebtsInput } from '../../data/people'
import { formatCents } from '../../lib/money'
import type { Category, DebtBalance, PersonSender, ReviewTransaction } from '../../lib/types'
import { paymentCategoryId, senderKey, type PaymentSuggestion } from '../people/debts'
import {
  debtsOwedBy,
  editsFor,
  incomePaymentFields,
  newPaymentDraft,
  type PersonPaymentDraft,
  type PersonPaymentPlan,
} from '../people/personPayment'

/** The text of a suggestion: what the movement pays of what the person has pending. */
export function suggestionText(s: PaymentSuggestion): { title: string; detail: string } {
  const paid = s.allocations.reduce((sum, a) => sum + a.amountCents, 0)
  return {
    title: `¿Es el pago de ${s.person.name}?`,
    detail:
      `${formatCents(paid)} de ${formatCents(s.pendingCents)} pendientes` +
      (needsSpread(s) ? ` · sobran ${formatCents(s.leftCents)}` : ''),
  }
}

/** Money left over needs a category: the suggestion opens the spread instead of linking. */
export function needsSpread(s: PaymentSuggestion): boolean {
  return s.kind === 'owed' && s.leftCents > 0
}

/**
 * What "Sí, ligar" saves: the movement confirmed in the category of the debts
 * it pays (with refund splits to the expenses they paid back), and the
 * payments. `budgetMonth` is the card's choice ("YYYY-MM" or null);
 * `rememberSender`, its "Recordar esta cuenta" switch.
 */
export function linkInput(
  t: ReviewTransaction,
  s: PaymentSuggestion,
  categories: Category[],
  openDebts: DebtBalance[],
  budgetMonth: string | null,
  rememberSender = false,
): { input: SaveWithDebtsInput } | { error: string } {
  if (t.type === 'transfer' || !t.amount_cents) return { error: 'Este movimiento no paga deudas.' }
  const debts = openDebts.filter((d) => s.allocations.some((a) => a.debtId === d.id))
  if (s.kind === 'owed') {
    const built = incomePaymentFields({
      amountCents: t.amount_cents,
      date: t.occurred_on,
      allocations: s.allocations,
      debts,
      categories,
      budgetMonth,
      surplus: { categoryId: null, budgetMonth: null },
    })
    if ('error' in built) return built
    return paymentInput(t, t.amount_cents, { ...built, allocations: s.allocations }, rememberSender)
  }
  const categoryId = paymentCategoryId(s.kind, debts, categories)
  if (!categoryId) return { error: 'Falta la categoría para este pago. Revisa tus categorías.' }
  return {
    input: {
      id: t.id,
      fromStatus: 'pending_review',
      fields: {
        status: 'confirmed',
        amount_cents: t.amount_cents,
        category_id: categoryId,
        budget_month: null,
        refund_splits: [],
      },
      payments: s.allocations.map((a) => ({ debt_id: a.debtId, amount_cents: a.amountCents })),
      rememberSender,
    },
  }
}

/** The save behind "Es un pago de una persona" (and "Sí, ligar"). */
export function paymentInput(
  t: ReviewTransaction,
  amountCents: number,
  result: Exclude<PersonPaymentPlan['result'], { error: string }>,
  rememberSender: boolean,
  accountId?: string,
): { input: SaveWithDebtsInput } {
  return {
    input: {
      id: t.id,
      fromStatus: 'pending_review',
      fields: {
        status: 'confirmed',
        amount_cents: amountCents,
        ...result.fields,
        ...(t.account_id || !accountId ? {} : { account_id: accountId }),
      },
      payments: result.allocations.map((a) => ({ debt_id: a.debtId, amount_cents: a.amountCents })),
      ...(result.parts.length > 0 ? { incomeParts: result.parts } : {}),
      rememberSender,
    },
  }
}

/** Who a payment is probably from, to open the spread with them chosen. */
export function likelyPayer(
  merchant: string | null,
  suggestion: PaymentSuggestion | undefined,
  senders: PersonSender[],
  openDebts: DebtBalance[],
): string | null {
  if (suggestion?.kind === 'owed') return suggestion.person.id
  const owing = new Set(
    openDebts.filter((d) => d.direction === 'owed_to_me' && d.pending_cents > 0).map((d) => d.person_id),
  )
  const key = senderKey(merchant)
  const remembered = senders.find((s) => s.sender_key === key)?.person_id
  if (remembered && owing.has(remembered)) return remembered
  return owing.size === 1 ? [...owing][0] : null
}

/** The draft the spread opens with: the suggested debts, else oldest first. */
export function openingDraft(
  personId: string,
  amountCents: number,
  suggestion: PaymentSuggestion | undefined,
  openDebts: DebtBalance[],
  budgetMonth: string | null,
): PersonPaymentDraft {
  const suggested = suggestion?.kind === 'owed' && suggestion.person.id === personId
  return {
    ...newPaymentDraft(personId),
    refundMonth: budgetMonth,
    edits: suggested
      ? editsFor(amountCents, debtsOwedBy(openDebts, personId), suggestion.allocations)
      : {},
  }
}
