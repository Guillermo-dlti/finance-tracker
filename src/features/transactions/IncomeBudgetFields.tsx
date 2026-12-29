import { Icon } from '../../components/Icon'
import { SegmentedControl } from '../../components/SegmentedControl'
import { autoBudgetMonth, budgetMonthOptions } from '../../lib/dates'
import { formatCents } from '../../lib/money'
import type { Category } from '../../lib/types'
import { monthLabel } from './budgetMonth'
import type { LeftoverDraft, LeftoverPlan } from './refundLeftover'
import { nextSplitAmount, splitTotal, type SplitRow } from './refundSplits'
import { SurplusFields } from './SurplusFields'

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
  leftover,
  leftoverPlan,
  onLeftoverChange,
  recentCategoryIds,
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
  leftover: LeftoverDraft
  /** planLeftover of the draft. */
  leftoverPlan: LeftoverPlan
  onLeftoverChange: (draft: LeftoverDraft) => void
  recentCategoryIds: (string | null)[]
}) {
  const { leftCents, options, category } = leftoverPlan
  return (
    <>
      <div className="group">
        <BudgetMonthRow
          date={date}
          isRefund={isRefund}
          value={budgetMonth}
          onChange={onBudgetMonthChange}
        />
      </div>

      {isRefund && (
        <RefundSplitFields
          idPrefix={idPrefix}
          categories={categories}
          refundCents={refundCents}
          rows={splits}
          onChange={onSplitsChange}
          leftover={
            leftCents > 0
              ? {
                  keep: leftover.keep,
                  onKeepChange: (keep) => onLeftoverChange({ ...leftover, keep }),
                }
              : undefined
          }
        />
      )}

      {leftCents > 0 && !leftover.keep && (
        <SurplusFields
          amountCents={leftCents}
          date={date}
          options={options}
          category={category}
          recentCategoryIds={recentCategoryIds}
          onCategoryChange={(categoryId) => onLeftoverChange({ ...leftover, categoryId })}
          showMonth
          month={leftover.month}
          onMonthChange={(month) => onLeftoverChange({ ...leftover, month })}
        />
      )}
    </>
  )
}

/** "Cuenta para": the budget month of an income or a refund. A grouped-list row. */
export function BudgetMonthRow({
  label = 'Cuenta para',
  date,
  isRefund,
  value,
  onChange,
}: {
  /** Accessible name, when there is more than one on screen. */
  label?: string
  date: string
  isRefund: boolean
  value: string | null
  onChange: (month: string | null) => void
}) {
  const options = budgetMonthOptions(date, isRefund)
  const auto = autoBudgetMonth(date, 'income', isRefund)
  const selected = value && options.includes(value) ? value : auto
  return (
    <div className="row field-row">
      <span className="row__title" aria-hidden="true">
        Cuenta para
      </span>
      <SegmentedControl
        className="field-row__segmented"
        size="small"
        label={label}
        options={options.map((m) => ({ value: m, label: monthLabel(m) }))}
        value={selected}
        onChange={(m) => onChange(m === auto ? null : m)}
      />
    </div>
  )
}

export function RefundSplitFields({
  idPrefix,
  categories,
  refundCents,
  rows,
  onChange,
  leftover,
}: {
  idPrefix: string
  categories: Category[]
  refundCents: number | null
  rows: SplitRow[]
  onChange: (rows: SplitRow[]) => void
  /** Offers to send what is left to another category instead of leaving it. */
  leftover?: { keep: boolean; onKeepChange: (keep: boolean) => void }
}) {
  const sending = leftover !== undefined && !leftover.keep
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
    <section className="section" aria-labelledby={titleId}>
      <div className="section__header">
        <h3 className="section__title" id={titleId}>
          Repartir reembolso
        </h3>
      </div>
      <ul className="group">
        {rows.map((row, index) => {
          const options = categories.filter(
            (c) =>
              c.kind === 'expense' &&
              (c.id === row.categoryId || (!c.archived && !used.has(c.id))),
          )
          return (
            <li key={index} className="row split-row">
              <select
                className="split-row__category"
                aria-label={`Categoría de la parte ${index + 1}`}
                value={row.categoryId}
                onChange={(e) => chooseCategory(index, e.target.value)}
              >
                <option value="">Categoría</option>
                {options.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                className="split-row__amount"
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
                className="icon-button split-row__remove"
                aria-label={`Quitar la parte ${index + 1}`}
                onClick={() => onChange(rows.filter((_, i) => i !== index))}
              >
                <Icon name="close" size={18} strokeWidth={2} />
              </button>
            </li>
          )
        })}
        <li>
          <button
            type="button"
            className="row split-add"
            onClick={() =>
              onChange([...rows, { categoryId: '', amount: nextSplitAmount(rows, refundCents) }])
            }
          >
            + Agregar categoría
          </button>
        </li>
      </ul>
      {leftover && (
        <SegmentedControl
          size="small"
          label="Qué pasa con lo que sobra"
          options={[
            { value: 'keep', label: 'Sin asignar' },
            { value: 'send', label: 'Mandar lo que sobra a…' },
          ]}
          value={leftover.keep ? 'keep' : 'send'}
          onChange={(choice) => leftover.onKeepChange(choice === 'keep')}
        />
      )}
      <div className="section__footer">
        {unassigned !== null && rows.length > 0 && !sending && (
          <p
            className={`split-total${unassigned < 0 ? ' split-total--over' : ''}`}
            aria-live="polite"
          >
            {unassigned < 0
              ? `Repartiste ${formatCents(-unassigned)} de más`
              : `Sin asignar: ${formatCents(unassigned)}`}
          </p>
        )}
        <p>
          Cada parte se resta de lo que te costó esa categoría.{' '}
          {sending
            ? 'Lo que sobra cuenta en la categoría que elijas abajo.'
            : 'Lo que no repartas queda como "Sin asignar" y se resta del total del mes.'}
        </p>
      </div>
    </section>
  )
}
