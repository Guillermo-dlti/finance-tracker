import { autoBudgetMonth, budgetMonthOptions } from '../../lib/dates'
import { formatCents } from '../../lib/money'
import type { Category } from '../../lib/types'
import { monthLabel } from './budgetMonth'
import { nextSplitAmount, splitTotal, type SplitRow } from './refundSplits'

/**
 * Income-only fields: which budget month it counts for and, for refunds, how
 * the refund is split across expense categories. Used by the quick entry form
 * and review.
 */
export function IncomeBudgetFields({
  idPrefix,
  date,
  isRefund,
  budgetMonth,
  onBudgetMonthChange,
  categories,
  refundCents,
  splits,
  onSplitsChange,
}: {
  idPrefix: string
  date: string
  isRefund: boolean
  /** "YYYY-MM" chosen by the user, or null for automatic. */
  budgetMonth: string | null
  onBudgetMonthChange: (month: string | null) => void
  categories: Category[]
  /** The refund amount as typed so far, or null if it is not valid yet. */
  refundCents: number | null
  splits: SplitRow[]
  onSplitsChange: (rows: SplitRow[]) => void
}) {
  const options = budgetMonthOptions(date, isRefund)
  const auto = autoBudgetMonth(date, 'income', isRefund)
  const selected = budgetMonth && options.includes(budgetMonth) ? budgetMonth : auto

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
        <RefundSplitFields
          idPrefix={idPrefix}
          categories={categories}
          refundCents={refundCents}
          rows={splits}
          onChange={onSplitsChange}
        />
      )}
    </>
  )
}

function RefundSplitFields({
  idPrefix,
  categories,
  refundCents,
  rows,
  onChange,
}: {
  idPrefix: string
  categories: Category[]
  refundCents: number | null
  rows: SplitRow[]
  onChange: (rows: SplitRow[]) => void
}) {
  const used = new Set(rows.map((r) => r.categoryId))
  const total = splitTotal(rows)
  const unassigned = refundCents === null ? null : refundCents - total
  const titleId = `${idPrefix}-splits`

  function update(index: number, patch: Partial<SplitRow>) {
    onChange(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)))
  }

  function chooseCategory(index: number, categoryId: string) {
    const row = rows[index]
    // The first category chosen proposes what is still unassigned.
    const amount = row.amount.trim()
      ? row.amount
      : nextSplitAmount(rows.filter((_, i) => i !== index), refundCents)
    update(index, { categoryId, amount })
  }

  return (
    <fieldset className="field split-fields" aria-labelledby={titleId}>
      <legend className="field__label" id={titleId}>
        Repartir reembolso
      </legend>
      <span className="field__hint">
        Cada parte se resta de lo que te costó esa categoría. Lo que no repartas queda como "Sin
        asignar" y se resta del total del mes.
      </span>
      {rows.length > 0 && (
        <ul className="split-list">
          {rows.map((row, index) => {
            const options = categories.filter(
              (c) =>
                c.kind === 'expense' &&
                (c.id === row.categoryId || (!c.archived && !used.has(c.id))),
            )
            return (
              <li key={index} className="split-row">
                <select
                  className="field__input split-row__category"
                  aria-label={`Categoría de la parte ${index + 1}`}
                  value={row.categoryId}
                  onChange={(e) => chooseCategory(index, e.target.value)}
                >
                  <option value="">Categoría</option>
                  {options.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.icon} {c.name}
                    </option>
                  ))}
                </select>
                <input
                  className="field__input split-row__amount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  aria-label={`Monto de la parte ${index + 1}`}
                  value={row.amount}
                  onChange={(e) => update(index, { amount: e.target.value })}
                />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Quitar la parte ${index + 1}`}
                  onClick={() => onChange(rows.filter((_, i) => i !== index))}
                >
                  ×
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <button
        type="button"
        className="button button--link"
        onClick={() =>
          onChange([...rows, { categoryId: '', amount: nextSplitAmount(rows, refundCents) }])
        }
      >
        + Agregar categoría
      </button>
      {unassigned !== null && rows.length > 0 && (
        <p
          className={`split-fields__unassigned${unassigned < 0 ? ' amount--expense' : ''}`}
          aria-live="polite"
        >
          {unassigned < 0
            ? `Repartiste ${formatCents(-unassigned)} de más`
            : `Sin asignar: ${formatCents(unassigned)}`}
        </p>
      )}
    </fieldset>
  )
}
