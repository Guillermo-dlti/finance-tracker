import { CategoryRow } from '../../components/CategoryPicker'
import { formatCents } from '../../lib/money'
import type { Category } from '../../lib/types'
import { BudgetMonthRow } from './IncomeBudgetFields'

/**
 * "Sobrante": money an income brings on top of what it covers (debts, or the
 * expenses a refund pays back), with its category and "Cuenta para". Used by
 * the payment of a person and by "Repartir reembolso".
 */
export function SurplusFields({
  amountCents,
  date,
  options,
  category,
  recentCategoryIds,
  onCategoryChange,
  showMonth,
  month,
  onMonthChange,
}: {
  amountCents: number
  date: string
  options: Category[]
  category: Category | undefined
  recentCategoryIds: (string | null)[]
  onCategoryChange: (categoryId: string) => void
  /** Off when another row on screen already says the month of this money. */
  showMonth: boolean
  month: string | null
  onMonthChange: (month: string | null) => void
}) {
  return (
    <section className="section" aria-labelledby="surplus-title">
      <div className="section__header">
        <h3 className="section__title" id="surplus-title">
          Sobrante
        </h3>
        <span className="surplus-amount">{formatCents(amountCents)}</span>
      </div>
      <div className="group">
        <CategoryRow
          label="Categoría del sobrante"
          options={options}
          recentIds={recentCategoryIds}
          value={category?.id ?? null}
          onChange={onCategoryChange}
        />
        {category && showMonth && (
          <BudgetMonthRow
            label="El sobrante cuenta para"
            date={date}
            isRefund={category.is_refund}
            value={month}
            onChange={onMonthChange}
          />
        )}
      </div>
    </section>
  )
}
