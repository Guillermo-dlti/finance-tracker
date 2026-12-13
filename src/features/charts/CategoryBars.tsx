import type { CategorySpending } from '../../lib/budget'
import { formatCents } from '../../lib/money'
import type { Category } from '../../lib/types'

/** Horizontal bars of spending per category, largest first. */
export function CategoryBars({
  data,
  categoriesById,
}: {
  data: CategorySpending[]
  categoriesById: Map<string, Category>
}) {
  const total = data.reduce((sum, d) => sum + d.cents, 0)
  const max = data[0]?.cents ?? 0
  if (total === 0) return <p className="muted">No hay gastos en este mes.</p>

  return (
    <ul className="category-bars">
      {data.map((d) => {
        const category = categoriesById.get(d.categoryId)
        const pct = Math.round((d.cents * 100) / total)
        return (
          <li key={d.categoryId} className="category-bars__row">
            <div className="category-bars__label">
              <span>
                <span aria-hidden="true">{category?.icon} </span>
                {category?.name ?? 'Sin categoría'}
              </span>
              <span className="category-bars__value">
                {formatCents(d.cents)} <span className="muted">· {pct} %</span>
              </span>
            </div>
            <svg
              className="category-bars__track"
              viewBox="0 0 100 8"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <rect width="100" height="8" rx="4" className="category-bars__bg" />
              <rect
                width={Math.max(2, (d.cents / max) * 100)}
                height="8"
                rx="4"
                fill={category?.color ?? 'var(--color-muted)'}
              />
            </svg>
          </li>
        )
      })}
    </ul>
  )
}
