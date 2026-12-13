import { autoBudgetMonth, budgetMonthOptions } from '../../lib/dates'
import type { Category } from '../../lib/types'
import { monthLabel } from './budgetMonth'

/**
 * Income-only fields: which budget month it counts for and, for refunds,
 * which expense category it covers. Used by the quick entry form and review.
 */
export function IncomeBudgetFields({
  idPrefix,
  date,
  isRefund,
  budgetMonth,
  onBudgetMonthChange,
  categories,
  coversCategoryId,
  onCoversCategoryChange,
}: {
  idPrefix: string
  date: string
  isRefund: boolean
  /** "YYYY-MM" chosen by the user, or null for automatic. */
  budgetMonth: string | null
  onBudgetMonthChange: (month: string | null) => void
  categories: Category[]
  coversCategoryId: string
  onCoversCategoryChange: (id: string) => void
}) {
  const options = budgetMonthOptions(date, isRefund)
  const auto = autoBudgetMonth(date, 'income', isRefund)
  const selected = budgetMonth && options.includes(budgetMonth) ? budgetMonth : auto
  const expenseCategories = categories.filter(
    (c) => c.kind === 'expense' && (!c.archived || c.id === coversCategoryId),
  )

  return (
    <>
      <div className="field">
        <span className="field__label" id={`${idPrefix}-budget-month`}>
          Cuenta para
        </span>
        <div className="segmented" role="group" aria-labelledby={`${idPrefix}-budget-month`}>
          {options.map((m) => (
            <button
              key={m}
              type="button"
              className={`segmented__item${selected === m ? ' segmented__item--active' : ''}`}
              aria-pressed={selected === m}
              onClick={() => onBudgetMonthChange(m === auto ? null : m)}
            >
              {monthLabel(m)}
            </button>
          ))}
        </div>
      </div>

      {isRefund && (
        <label className="field" htmlFor={`${idPrefix}-covers`}>
          <span className="field__label">Cubre gasto de</span>
          <select
            id={`${idPrefix}-covers`}
            className="field__input"
            value={coversCategoryId}
            onChange={(e) => onCoversCategoryChange(e.target.value)}
          >
            <option value="">Ninguna en particular</option>
            {expenseCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  )
}
