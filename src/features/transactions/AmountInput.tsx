import { amountGhost } from './amountDisplay'

/**
 * The big centered amount: what is typed in the text color and the missing
 * cents in gray. The gray part sits in a copy of the text laid under the
 * input, so the caret and selection stay native.
 */
export function AmountInput({
  value,
  onChange,
  autoFocus,
}: {
  value: string
  onChange: (value: string) => void
  autoFocus?: boolean
}) {
  const empty = value.trim() === ''
  return (
    <label className="amount-input">
      <span className="amount-input__label" aria-hidden="true">
        Monto
      </span>
      <span className="amount-input__figure">
        <span className={empty ? 'amount-input__ghost' : undefined} aria-hidden="true">
          $
        </span>
        <span className="amount-input__box">
          <span className="amount-input__mirror" aria-hidden="true">
            <span className="amount-input__typed">{value}</span>
            <span className="amount-input__ghost">{amountGhost(value)}</span>
          </span>
          <input
            className="amount-input__control"
            type="text"
            inputMode="decimal"
            aria-label="Monto"
            autoComplete="off"
            autoFocus={autoFocus}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        </span>
      </span>
    </label>
  )
}
