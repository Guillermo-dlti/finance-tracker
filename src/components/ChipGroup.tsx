import { useEffect, useRef, type ReactNode } from 'react'
import { radioKeyDown, radioTabIndex } from './radioKeys'

/**
 * Pill chips to pick one option; the chosen one is inverted (black with
 * white text, the other way around in dark mode).
 */
export function ChipGroup<T extends string>({
  options,
  value,
  onChange,
  label,
  scroll = false,
  large = false,
  radio = false,
  after,
}: {
  options: { value: T; label: string }[]
  /** The chosen option; null when nothing is chosen yet. */
  value: T | null
  onChange: (value: T) => void
  /** Accessible name of the group. */
  label: string
  /** One line that scrolls sideways instead of wrapping. */
  scroll?: boolean
  /** 36 px chips on the page background (category choice). */
  large?: boolean
  /** A radio group (a value to save) instead of toggle buttons (filters). */
  radio?: boolean
  /** Extra chip after the options, e.g. "Ver todas". */
  after?: ReactNode
}) {
  const rowRef = useRef<HTMLDivElement>(null)
  // Bring the chosen chip into view when the row is scrolled sideways.
  useEffect(() => {
    if (!scroll) return
    const chip = rowRef.current?.querySelector<HTMLElement>(
      '[aria-pressed="true"], [aria-checked="true"]',
    )
    chip?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' })
  }, [scroll, value])
  const anyChecked = options.some((o) => o.value === value)
  return (
    <div
      ref={rowRef}
      className={`chip-row${scroll ? ' chip-row--scroll' : ''}`}
      role={radio ? 'radiogroup' : 'group'}
      aria-label={label}
      onKeyDown={radio ? radioKeyDown : undefined}
    >
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          className={`filter-chip${large ? ' filter-chip--large' : ''}`}
          {...(radio
            ? {
                role: 'radio',
                'aria-checked': value === o.value,
                tabIndex: radioTabIndex(value === o.value, i, anyChecked),
              }
            : { 'aria-pressed': value === o.value })}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
      {after}
    </div>
  )
}
