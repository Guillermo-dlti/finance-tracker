import { Icon } from '../../components/Icon'
import type { PadKey } from './keypad'

const KEYS: PadKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'delete']

/**
 * The quick entry keypad: digits, decimal point and delete, in phone order.
 * Folded away (`open` false) it slides shut and leaves its room to the form.
 */
export function NumberPad({
  onKey,
  open = true,
  id,
}: {
  onKey: (key: PadKey) => void
  open?: boolean
  id?: string
}) {
  return (
    <div
      id={id}
      className={`number-pad-fold${open ? '' : ' number-pad-fold--closed'}`}
      aria-hidden={open ? undefined : true}
      inert={!open}
    >
      <div className="number-pad-fold__inner">
        <div className="number-pad" role="group" aria-label="Teclado numérico">
          {KEYS.map((key) => (
            <button
              key={key}
              type="button"
              className={`number-pad__key${key === 'delete' || key === '.' ? ' number-pad__key--aux' : ''}`}
              aria-label={key === 'delete' ? 'Borrar' : key === '.' ? 'Punto decimal' : key}
              // Keep the focus where it is, and answer on touch down like a keyboard.
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => onKey(key)}
            >
              {key === 'delete' ? <Icon name="backspace" size={26} strokeWidth={1.8} /> : key}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
