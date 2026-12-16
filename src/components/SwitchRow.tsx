import { useId, type ReactNode } from 'react'

/**
 * A grouped-list row with an iOS switch on the right. The switch is a native
 * checkbox with role="switch", so the keyboard and screen readers treat it as
 * an on/off control; tapping anywhere on the row toggles it.
 */
export function SwitchRow({
  title,
  subtitle,
  checked,
  onChange,
  disabled = false,
}: {
  title: string
  subtitle?: ReactNode
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}) {
  const id = useId()
  const titleId = `${id}-title`
  const subtitleId = `${id}-sub`
  return (
    <label className="row switch-row" htmlFor={id}>
      <span className="row__text">
        <span className="row__title" id={titleId}>
          {title}
        </span>
        {subtitle && (
          <span className="row__subtitle" id={subtitleId}>
            {subtitle}
          </span>
        )}
      </span>
      <input
        id={id}
        type="checkbox"
        role="switch"
        className="switch"
        checked={checked}
        disabled={disabled}
        aria-labelledby={titleId}
        aria-describedby={subtitle ? subtitleId : undefined}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  )
}
