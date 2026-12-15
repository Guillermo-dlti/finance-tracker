import { Icon } from '../../components/Icon'
import type { PadKey } from './keypad'

const KEYS: PadKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'delete']

/** The quick entry keypad: digits, decimal point and delete, in phone order. */
export function NumberPad({ onKey }: { onKey: (key: PadKey) => void }) {
  return (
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
  )
}
