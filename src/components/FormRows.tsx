import type { ReactNode } from 'react'
import { Icon } from './Icon'
import { openPicker } from './openPicker'

/*
 * Form fields as rows of a grouped list: label on the left, value on the
 * right. Pickers show their choice as text with a chevron; the native control
 * lies invisible over the whole row, so the iPhone opens its own picker.
 */

function PickerRow({ label, text, placeholder, children }: {
  label: string
  text: string
  /** Shown in gray when there is no choice yet. */
  placeholder?: boolean
  children: ReactNode
}) {
  return (
    <div className="row field-row">
      <span className="row__title" aria-hidden="true">
        {label}
      </span>
      <span className={`field-row__value${placeholder ? ' field-row__value--placeholder' : ''}`} aria-hidden="true">
        <span className="field-row__text">{text}</span>
        <Icon name="chevronRight" size={14} strokeWidth={2.2} className="row__chevron" />
      </span>
      {children}
    </div>
  )
}

export function SelectRow({
  label,
  value,
  onChange,
  placeholder,
  options,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  /** First empty option ("Elige una cuenta"); also the text while nothing is chosen. */
  placeholder?: string
  options: { value: string; label: string }[]
}) {
  const chosen = options.find((o) => o.value === value)
  return (
    <PickerRow label={label} text={chosen?.label ?? placeholder ?? ''} placeholder={!chosen}>
      <select
        className="field-row__control"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </PickerRow>
  )
}

export function DateRow({
  label,
  value,
  text,
  onChange,
}: {
  label: string
  /** "YYYY-MM-DD" */
  value: string
  /** How the date reads in the row ("Hoy"). */
  text: string
  onChange: (value: string) => void
}) {
  return (
    <PickerRow label={label} text={text} placeholder={!value}>
      <input
        className="field-row__control"
        type="date"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onClick={openPicker}
      />
    </PickerRow>
  )
}

export function TextRow({
  label,
  value,
  onChange,
  maxLength,
  placeholder = 'Opcional',
  inputMode,
  hint,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  maxLength?: number
  placeholder?: string
  inputMode?: 'text' | 'decimal' | 'numeric'
  /** Accessible description, e.g. the id of a footer paragraph. */
  hint?: string
}) {
  return (
    <label className="row field-row">
      <span className="row__title field-row__label">{label}</span>
      <input
        className="field-row__input"
        type="text"
        inputMode={inputMode}
        aria-describedby={hint}
        placeholder={placeholder}
        maxLength={maxLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}
