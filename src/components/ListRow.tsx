import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from './Icon'

interface ListRowProps {
  title: ReactNode
  subtitle?: ReactNode
  /** Right-hand value, usually an amount. */
  value?: ReactNode
  /** Small text under the value ("por pagar"). */
  valueSub?: ReactNode
  strongValue?: boolean
  valueClassName?: string
  /** Makes the row a link with a chevron. */
  to?: string
  /** Router state sent with `to`, e.g. which screen the link was opened from. */
  state?: unknown
  /** Makes the row a button. */
  onClick?: () => void
  chevron?: boolean
  /** Count shown as a gray capsule before the chevron; hidden when 0. */
  badge?: number
  ariaLabel?: string
  className?: string
  /** Something before the text, e.g. the selection circle. */
  leading?: ReactNode
  /** A toggle row (selection mode): reported as pressed or not. */
  pressed?: boolean
}

/** One row of a grouped list: title and subtitle on the left, value on the right. */
export function ListRow({
  title,
  subtitle,
  value,
  valueSub,
  strongValue = false,
  valueClassName,
  to,
  state,
  onClick,
  chevron = Boolean(to),
  badge,
  ariaLabel,
  className,
  leading,
  pressed,
}: ListRowProps) {
  const rowClass = className ? `row ${className}` : 'row'
  const content = (
    <>
      {leading}
      <span className="row__text">
        <span className="row__title">{title}</span>
        {subtitle && <span className="row__subtitle">{subtitle}</span>}
      </span>
      {(value !== undefined || valueSub) && (
        <span
          className={['row__value', strongValue && 'row__value--strong', valueClassName]
            .filter(Boolean)
            .join(' ')}
        >
          {value !== undefined && <span>{value}</span>}
          {valueSub && <span className="row__value-sub">{valueSub}</span>}
        </span>
      )}
      {badge !== undefined && badge > 0 && <span className="row__badge">{badge}</span>}
      {chevron && <Icon name="chevronRight" size={16} strokeWidth={2} className="row__chevron" />}
    </>
  )

  if (to) {
    return (
      <Link to={to} state={state} className={rowClass} aria-label={ariaLabel}>
        {content}
      </Link>
    )
  }
  if (onClick) {
    return (
      <button
        type="button"
        className={rowClass}
        onClick={onClick}
        aria-label={ariaLabel}
        aria-pressed={pressed}
      >
        {content}
      </button>
    )
  }
  return <div className={rowClass}>{content}</div>
}
