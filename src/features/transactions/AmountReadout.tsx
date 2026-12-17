import { useEffect, useRef } from 'react'
import { amountGhost } from './amountDisplay'
import { groupThousands } from './keypad'

const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * The big amount at the top of quick entry, typed with the number pad: what
 * is typed in the text color, the missing cents in gray. The newest digit
 * pops in; `shake` (a counter) shakes the amount when a key is refused.
 */
export function AmountReadout({
  value,
  shake,
  pad,
}: {
  value: string
  shake: number
  /** The number pad it opens when touched: whether it is out, and its id. */
  pad?: { open: boolean; id: string; onShow: () => void }
}) {
  const figureRef = useRef<HTMLOutputElement>(null)

  useEffect(() => {
    if (shake === 0 || prefersReducedMotion()) return
    figureRef.current?.animate?.(
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(-10px)' },
        { transform: 'translateX(8px)' },
        { transform: 'translateX(-5px)' },
        { transform: 'translateX(3px)' },
        { transform: 'translateX(0)' },
      ],
      { duration: 360, easing: 'ease-out' },
    )
  }, [shake])

  const shown = groupThousands(value)
  const empty = value === ''
  return (
    <div className="amount-readout">
      {pad && (
        // Lies over the whole amount, so the live readout stays its own element.
        <button
          type="button"
          className="amount-readout__edit"
          aria-label="Editar monto"
          aria-expanded={pad.open}
          aria-controls={pad.id}
          onClick={pad.onShow}
        />
      )}
      <span className="amount-readout__label" aria-hidden="true">
        Monto
      </span>
      <output
        ref={figureRef}
        className="amount-readout__figure"
        data-size={shown.length > 11 ? 's' : shown.length > 8 ? 'm' : undefined}
        aria-label="Monto"
        aria-live="polite"
      >
        <span className={empty ? 'amount-readout__ghost' : undefined}>$</span>
        {/* Remounting the last character on every change replays its pop. */}
        <span>{shown.slice(0, -1)}</span>
        {shown && (
          <span key={value.length} className="amount-readout__last">
            {shown.slice(-1)}
          </span>
        )}
        <span className="amount-readout__ghost">{amountGhost(value)}</span>
      </output>
    </div>
  )
}
