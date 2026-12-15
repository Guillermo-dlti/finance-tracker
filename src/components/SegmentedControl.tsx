import { radioKeyDown, radioTabIndex } from './radioKeys'

/** iOS segmented control: gray track, white pill on the chosen option. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  radio = false,
  className,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  /** Accessible name of the group. */
  label: string
  /** A radio group (one of several kinds) instead of toggle buttons (views). */
  radio?: boolean
  className?: string
}) {
  const anyChecked = options.some((o) => o.value === value)
  return (
    <div
      className={['segmented', className].filter(Boolean).join(' ')}
      role={radio ? 'radiogroup' : 'group'}
      aria-label={label}
      onKeyDown={radio ? radioKeyDown : undefined}
    >
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          className="segmented__item"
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
    </div>
  )
}
