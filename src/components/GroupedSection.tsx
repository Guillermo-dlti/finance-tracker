import type { ReactNode } from 'react'
import { Link } from 'react-router'

/**
 * iOS Settings-style section: a small-caps header, then a rounded card on the
 * gray page. Children are rows (separated, never after the last one) or, with
 * `padded`, free content.
 */
export function GroupedSection({
  title,
  action,
  footer,
  padded = false,
  as = 'div',
  children,
}: {
  title?: string
  /** Link at the right of the header, e.g. "Ver todos". */
  action?: { label: string; to: string } | { label: string; onClick: () => void }
  footer?: ReactNode
  padded?: boolean
  /** `ul` when the rows are list items. */
  as?: 'div' | 'ul'
  children: ReactNode
}) {
  const Group = as
  return (
    <section className="section">
      {(title || action) && (
        <div className="section__header">
          {title && <h2 className="section__title">{title}</h2>}
          {action &&
            ('to' in action ? (
              <Link to={action.to} className="section__action">
                {action.label}
              </Link>
            ) : (
              <button type="button" className="section__action" onClick={action.onClick}>
                {action.label}
              </button>
            ))}
        </div>
      )}
      <Group className={`group${padded ? ' group--padded' : ''}`}>{children}</Group>
      {footer && <p className="section__footer">{footer}</p>}
    </section>
  )
}

/**
 * A section header over free content that brings its own card, e.g. a
 * ticket or a chart.
 */
export function TitledSection({
  title,
  action,
  footer,
  children,
}: {
  title: string
  /** Control at the right of the header, e.g. "Confirmar todos". */
  action?: ReactNode
  footer?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="section">
      <div className="section__header">
        <h2 className="section__title">{title}</h2>
        {action}
      </div>
      {children}
      {footer && <p className="section__footer">{footer}</p>}
    </section>
  )
}
