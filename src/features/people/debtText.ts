import { formatShortDate } from '../../lib/dates'
import { formatCents } from '../../lib/money'
import type { Category, DebtBalance, DebtDirection, IOweKind } from '../../lib/types'
import { debtClass } from './debts'

/** What kind of debt it is, in a few words. */
export function debtKindLabel(debt: DebtBalance, categoriesById: Map<string, Category>): string {
  switch (debtClass(debt)) {
    case 'refund':
      return categoriesById.get(debt.transaction_category_id ?? '')?.role === 'loans'
        ? 'Préstamo'
        : 'Gasto compartido'
    case 'settlement':
      return 'Sin movimiento'
    case 'i_owe_expense': {
      const name = categoriesById.get(debt.category_id ?? '')?.name
      return name ? `Gasto tuyo · ${name}` : 'Gasto tuyo'
    }
    case 'i_owe_borrowed':
      return 'Te prestó'
  }
}

/** The debt's own description, else its expense's, else its kind. */
export function debtTitle(debt: DebtBalance, categoriesById: Map<string, Category>): string {
  return (
    debt.description?.trim() ||
    debt.transaction_description?.trim() ||
    debt.transaction_merchant?.trim() ||
    debtKindLabel(debt, categoriesById)
  )
}

/** "10 dic · Gasto compartido" */
export function debtSubtitle(debt: DebtBalance, categoriesById: Map<string, Category>): string {
  return `${formatShortDate(debt.occurred_on)} · ${debtKindLabel(debt, categoriesById)}`
}

/** "Pagado $100.00 de $300.00", or null while nothing is paid. */
export function paidText(debt: Pick<DebtBalance, 'paid_cents' | 'amount_cents'>): string | null {
  return debt.paid_cents > 0
    ? `Pagado ${formatCents(debt.paid_cents)} de ${formatCents(debt.amount_cents)}`
    : null
}

/**
 * What noting a debt by hand does to the budget, for the note under the
 * "Anotar deuda" form. Null while "¿Qué fue?" has no answer.
 */
export function debtBudgetNote(
  direction: DebtDirection,
  kind: IOweKind | null,
  categoryName: string | null,
): string | null {
  if (direction === 'owed_to_me') {
    return 'No toca tu presupuesto. Cuando te pague, el cobro no cuenta como ingreso.'
  }
  if (kind === 'expense') {
    return categoryName
      ? `No toca tu presupuesto hasta que pagues. Cuando le pagues, el pago cuenta como gasto en ${categoryName}.`
      : 'No toca tu presupuesto hasta que pagues. Cuando le pagues, el pago cuenta como gasto en la categoría que elijas.'
  }
  if (kind === 'borrowed') {
    return 'No toca tu presupuesto. Cuando le pagues, el pago no cuenta en tu presupuesto.'
  }
  return null
}
