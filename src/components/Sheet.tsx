import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface SheetProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  /** Extra class for the sheet, e.g. a shorter picker sheet. */
  className?: string
  /** Header control on the left, in place of "Cancelar" (e.g. "Limpiar"). */
  leading?: ReactNode
  /** Header control on the right (e.g. "Listo"). */
  trailing?: ReactNode
}

/** Pulled down past this (px), or flicked faster than FLICK_SPEED, the sheet closes. */
const CLOSE_DISTANCE = 120
const FLICK_SPEED = 0.5 // px per ms
/** Fallback in case the exit animation never reports its end (e.g. tests). */
const EXIT_MS = 260

/** Open sheets, bottom to top: Escape only closes the one on top. */
const stack: symbol[] = []

/**
 * The page under a sheet does not scroll (and PullToRefresh leaves it alone)
 * while any sheet is open. It follows the stack instead of each sheet saving
 * and restoring the value: two open sheets re-rendering together would
 * otherwise restore each other's "hidden" and leave the page locked.
 */
function lockPage() {
  document.body.style.overflow = stack.length > 0 ? 'hidden' : ''
}

/**
 * Glass bottom sheet over a dimmed screen, with "Cancelar" on the left.
 * It can be pulled down from the handle or the header to close it, and
 * stacks over another sheet (the category picker over quick entry).
 */
export function Sheet({
  open,
  title,
  onClose,
  children,
  className,
  leading,
  trailing,
}: SheetProps) {
  // Stays mounted while the exit animation plays.
  const [mounted, setMounted] = useState(open)
  const [prevOpen, setPrevOpen] = useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) setMounted(true)
  }
  const closing = mounted && !open
  const keyboardInset = useKeyboardInset(open)
  const sheetRef = useRef<HTMLDivElement>(null)
  const backdropRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{
    y: number
    t: number
    dy: number
    speed: number
    moving: boolean
  } | null>(null)

  useEffect(() => {
    if (!open) return
    const id = Symbol(title)
    stack.push(id)
    lockPage()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stack[stack.length - 1] === id) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      stack.splice(stack.indexOf(id), 1)
      lockPage()
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose, title])

  useEffect(() => {
    if (!closing) return
    const timer = setTimeout(() => setMounted(false), EXIT_MS)
    return () => clearTimeout(timer)
  }, [closing])

  if (!mounted) return null

  function setPull(dy: number, animate: boolean) {
    const sheet = sheetRef.current
    const backdrop = backdropRef.current
    if (!sheet || !backdrop) return
    sheet.style.transition = animate ? '' : 'none'
    backdrop.classList.toggle('sheet-backdrop--dragging', !animate)
    sheet.style.transform = dy ? `translateY(${dy}px)` : ''
    if (dy > 0) backdrop.style.setProperty('--dim', String(Math.max(0, 1 - dy / sheet.offsetHeight)))
    else backdrop.style.removeProperty('--dim')
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    drag.current = { y: e.clientY, t: e.timeStamp, dy: 0, speed: 0, moving: false }
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d) return
    const raw = e.clientY - d.y
    if (!d.moving) {
      // A tap on "Cancelar" must stay a tap: only a real move becomes a drag.
      if (Math.abs(raw) < 4) return
      d.moving = true
      try {
        // Keep getting the moves even if the finger leaves the element.
        e.currentTarget.setPointerCapture?.(e.pointerId)
      } catch {
        // The pointer is already gone: nothing to keep.
      }
    }
    // Down follows the finger; up resists like a rubber band.
    const dy = raw > 0 ? raw : -Math.sqrt(-raw) * 2
    const dt = Math.max(1, e.timeStamp - d.t)
    d.speed = (dy - d.dy) / dt
    d.dy = dy
    d.t = e.timeStamp
    setPull(dy, false)
  }

  function onPointerUp() {
    const d = drag.current
    drag.current = null
    if (!d?.moving) return
    if (d.dy > CLOSE_DISTANCE || (d.dy > 24 && d.speed > FLICK_SPEED)) {
      // Leave it where the finger let go; the exit animation starts there.
      sheetRef.current?.style.setProperty('--pull', `${d.dy}px`)
      setPull(0, true)
      onClose()
    } else {
      setPull(0, true)
    }
  }

  return createPortal(
    <div
      ref={backdropRef}
      className={`sheet-backdrop${closing ? ' sheet-backdrop--closing' : ''}`}
      onClick={closing ? undefined : onClose}
    >
      <div
        ref={sheetRef}
        className={['sheet', closing && 'sheet--closing', className].filter(Boolean).join(' ')}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{
          bottom: keyboardInset,
          // Above the on-screen keyboard, the sheet gets shorter.
          maxHeight: keyboardInset
            ? `calc(100dvh - var(--safe-top) - 40px - ${keyboardInset}px)`
            : undefined,
        }}
        onClick={(e) => e.stopPropagation()}
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) setMounted(false)
        }}
      >
        <div
          className="sheet__grab"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div className="sheet__handle" aria-hidden="true" />
          <div className="sheet__header">
            {leading ?? (
              <button type="button" className="sheet__cancel" onClick={onClose}>
                Cancelar
              </button>
            )}
            <h2 className="sheet__title">{title}</h2>
            {trailing ?? <span aria-hidden="true" />}
          </div>
        </div>
        <div className="sheet__body">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

/**
 * Height covered by the on-screen keyboard. iOS standalone PWAs don't resize
 * the layout viewport, so a bottom sheet would end up behind the keyboard.
 */
function useKeyboardInset(active: boolean): number {
  const [inset, setInset] = useState(0)

  useEffect(() => {
    const vv = window.visualViewport
    if (!active || !vv) return
    const update = () => {
      setInset(Math.max(0, window.innerHeight - vv.height - vv.offsetTop))
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [active])

  return active ? inset : 0
}
