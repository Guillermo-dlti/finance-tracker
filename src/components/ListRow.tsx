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
  /** Makes the row a button. */
  onClick?: () => void
  chevron?: boolean
  ariaLabel?: string
  className?: string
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
  onClick,
  chevron = Boolean(to),
  ariaLabel,
  className,
}: ListRowProps) {
  const rowClass = className ? `row ${className}` : 'row'
  const content = (
    <>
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
      {chevron && <Icon name="chevronRight" size={16} strokeWidth={2} className="row__chevron" />}
    </>
  )

  if (to) {
    return (
      <Link to={to} className={rowClass} aria-label={ariaLabel}>
        {content}
      </Link>
    )
  }
  if (onClick) {
    return (
      <button type="button" className={rowClass} onClick={onClick} aria-label={ariaLabel}>
        {content}
      </button>
    )
  }
  return <div className={rowClass}>{content}</div>
}
