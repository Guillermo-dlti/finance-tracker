import { useEffect, useRef, useState, type KeyboardEvent } from 'react'

/** How long to hold before it fires. */
export const HOLD_MS = 600

/**
 * A button that only acts after being held down (destructive actions): it
 * fills while held and fires when full. Letting go early cancels it; a
 * plain tap says to hold it. The fill is drawn from script, so it stays
 * visible with reduced motion: it is information, not decoration.
 */
export function HoldButton({
  label,
  onConfirm,
  disabled = false,
  busyLabel,
  busy = false,
  className,
  onTap,
}: {
  label: string
  onConfirm: () => void
  disabled?: boolean
  /** Shown instead of the label while the action runs ("Borrando…"). */
  busyLabel?: string
  busy?: boolean
  className?: string
  /** Called on a plain tap instead of showing the hint under the button. */
  onTap?: () => void
}) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const hold = useRef<{ start: number; frame: number } | null>(null)
  const [hint, setHint] = useState(false)

  useEffect(() => () => {
    if (hold.current) cancelAnimationFrame(hold.current.frame)
  }, [])

  function setProgress(p: number) {
    buttonRef.current?.style.setProperty('--hold', String(p))
  }

  function start() {
    if (disabled || busy || hold.current) return
    setHint(false)
    const startAt = performance.now()
    const tick = (now: number) => {
      if (!hold.current) return
      const p = Math.min(1, (now - startAt) / HOLD_MS)
      setProgress(p)
      if (p >= 1) {
        hold.current = null
        setProgress(0)
        onConfirm()
        return
      }
      hold.current.frame = requestAnimationFrame(tick)
    }
    hold.current = { start: startAt, frame: requestAnimationFrame(tick) }
  }

  function stop() {
    if (!hold.current) return
    cancelAnimationFrame(hold.current.frame)
    // Let go well before the end: it was a tap, so explain the gesture.
    if (performance.now() - hold.current.start < HOLD_MS * 0.8) {
      if (onTap) onTap()
      else setHint(true)
    }
    hold.current = null
    setProgress(0)
  }

  const isKey = (e: KeyboardEvent) => e.key === 'Enter' || e.key === ' '

  return (
    <span className="hold-button-wrap">
      <button
        ref={buttonRef}
        type="button"
        className={['hold-button', className].filter(Boolean).join(' ')}
        disabled={disabled || busy}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return
          start()
        }}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (!isKey(e)) return
          e.preventDefault()
          if (!e.repeat) start()
        }}
        onKeyUp={(e) => isKey(e) && stop()}
      >
        <span className="hold-button__label">{busy && busyLabel ? busyLabel : label}</span>
      </button>
      {!onTap && (
        <span className="hold-button__hint" aria-live="polite">
          {hint ? 'Mantén presionado para confirmar' : ''}
        </span>
      )}
    </span>
  )
}
