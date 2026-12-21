import { useRef, type KeyboardEvent, type RefObject } from 'react'
import { radioTabIndex } from './radioKeys'
import { nextIndex } from './segmented'
import { useLensScrub } from './useLensScrub'

/**
 * iOS 26 segmented control (Fitness's D / W / M / 6M / Y): a glass capsule
 * with a glass lens over the chosen option that springs to a tapped one.
 * Pressing the lens, or dragging sideways anywhere, scrubs: the lens swells
 * and follows the finger, the option under it lights up, and on release it
 * settles on the nearest option, which is only then reported to `onChange`.
 * A vertical drag is left to the page's scroll (touch-action: pan-y).
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  size = 'regular',
  fit = false,
  className,
}: {
  options: readonly { value: T; label: string }[]
  /** The chosen option; null (or a value not in `options`) when none is. */
  value: T | null
  onChange: (value: T) => void
  /** Accessible name of the radio group. */
  label: string
  /** "small" fits beside a row's title (32 px instead of 40 px). */
  size?: 'regular' | 'small'
  /** Each option as wide as its text, instead of equal widths. */
  fit?: boolean
  className?: string
}) {
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([])
  const selected = options.findIndex((o) => o.value === value)
  const { rootRef, ready, scrubbing, hover, lens, skipClick, handlers } = useLensScrub({
    count: options.length,
    selected,
    itemRefs: optionRefs,
    measureKey: options,
    onCommit: (index) => onChange(options[index].value),
  })

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    // From the focused option, like native radios (the choice may lag behind).
    const focused = optionRefs.current.indexOf(document.activeElement as HTMLButtonElement)
    const index = nextIndex(focused >= 0 ? focused : selected, event.key, options.length)
    if (index === null) return
    event.preventDefault()
    optionRefs.current[index]?.focus()
    if (index !== selected) onChange(options[index].value)
  }

  const anyChecked = selected >= 0
  return (
    <div
      ref={rootRef as RefObject<HTMLDivElement>}
      className={[
        'seg',
        size === 'small' && 'seg--small',
        fit && 'seg--fit',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      role="radiogroup"
      aria-label={label}
      data-ready={ready || undefined}
      data-scrubbing={scrubbing || undefined}
      onKeyDown={onKeyDown}
      {...handlers}
    >
      {lens && (
        <span
          className="seg__lens"
          aria-hidden="true"
          style={{ transform: `translateX(${lens.left}px)`, width: lens.width }}
        >
          <span className="seg__lens-glass" />
        </span>
      )}
      {options.map((o, i) => (
        <button
          key={o.value}
          ref={(el) => {
            optionRefs.current[i] = el
          }}
          type="button"
          className="seg__option"
          role="radio"
          aria-checked={i === selected}
          tabIndex={radioTabIndex(i === selected, i, anyChecked)}
          data-lit={i === hover || undefined}
          onClick={() => {
            if (skipClick.current) return
            if (i !== selected) onChange(o.value)
          }}
        >
          <span className="seg__text" data-label={o.label}>
            {o.label}
          </span>
        </button>
      ))}
    </div>
  )
}
