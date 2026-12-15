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
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  /** Accessible name of the group. */
  label: string
  /** One line that scrolls sideways instead of wrapping. */
  scroll?: boolean
  /** 36 px chips on the page background (category choice). */
  large?: boolean
}) {
  return (
    <div className={`chip-row${scroll ? ' chip-row--scroll' : ''}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={`filter-chip${large ? ' filter-chip--large' : ''}`}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
