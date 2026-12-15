import type { ReactNode } from 'react'
import { formatMonth } from '../lib/dates'
import { Icon } from './Icon'
import { openPicker } from './openPicker'

/*
 * Filter pills: a white pill with the current choice and a chevron. The native
 * control lies invisible on top, so the iPhone opens its own picker.
 */
function Pill({ text, children }: { text: string; children: ReactNode }) {
  return (
    <span className="pill pill--filter">
      <span className="pill__text" aria-hidden="true">
        {text}
      </span>
      <Icon name="chevronDown" size={14} strokeWidth={2.2} className="pill__chevron" />
      {children}
    </span>
  )
}

export function PillSelect({
  label,
  text,
  value,
  onChange,
  children,
}: {
  /** Accessible name. */
  label: string
  /** Visible text of the current choice. */
  text: string
  value: string
  onChange: (value: string) => void
  /** The `<option>` elements. */
  children: ReactNode
}) {
  return (
    <Pill text={text}>
      <select
        className="pill__control"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {children}
      </select>
    </Pill>
  )
}

/** A filter pill that opens a picker of our own (e.g. the category sheet). */
export function PillButton({
  label,
  text,
  onClick,
}: {
  /** Accessible name; the current choice is read after it. */
  label: string
  text: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className="pill pill--filter"
      aria-label={`${label}: ${text}`}
      aria-haspopup="dialog"
      onClick={onClick}
    >
      <span className="pill__text">{text}</span>
      <Icon name="chevronDown" size={14} strokeWidth={2.2} className="pill__chevron" />
    </button>
  )
}

export function MonthPill({
  month,
  onChange,
}: {
  /** "YYYY-MM" */
  month: string
  /** Receives "" when the picker is cleared. */
  onChange: (month: string) => void
}) {
  return (
    <Pill text={formatMonth(month).replace(' de ', ' ')}>
      <input
        className="pill__control"
        type="month"
        aria-label="Mes"
        value={month}
        onChange={(e) => onChange(e.target.value)}
        onClick={openPicker}
      />
    </Pill>
  )
}
