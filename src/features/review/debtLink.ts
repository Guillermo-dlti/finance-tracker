import type { SaveWithDebtsInput } from '../../data/people'
import { formatCents } from '../../lib/money'
import type { Category, DebtBalance, ReviewTransaction } from '../../lib/types'
import { debtSplits, paymentCategoryId, type PaymentSuggestion } from '../people/debts'
import { resolveBudgetMonth } from '../transactions/budgetMonth'

/** The text of a suggestion: what the movement pays of what the person has pending. */
export function suggestionText(s: PaymentSuggestion): { title: string; detail: string } {
  const paid = s.allocations.reduce((sum, a) => sum + a.amountCents, 0)
  return {
    title: `¿Es el pago de ${s.person.name}?`,
    detail: `${formatCents(paid)} de ${formatCents(s.pendingCents)} pendientes`,
  }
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
  const categoryId = paymentCategoryId(s.cls, debts, categories)
  if (!categoryId) return { error: 'Falta la categoría para este pago. Revisa tus categorías.' }
  const isRefund = s.cls === 'refund'
  return {
    input: {
      id: t.id,
      fromStatus: 'pending_review',
      fields: {
        status: 'confirmed',
        amount_cents: t.amount_cents,
        category_id: categoryId,
        budget_month:
          t.type === 'income' ? resolveBudgetMonth(t.occurred_on, isRefund, budgetMonth) : null,
        refund_splits: isRefund ? debtSplits(s.allocations, debts) : [],
      },
      payments: s.allocations.map((a) => ({ debt_id: a.debtId, amount_cents: a.amountCents })),
      rememberSender,
    },
  }
}
