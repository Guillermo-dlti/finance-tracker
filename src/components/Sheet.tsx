import { useEffect, useState, type ReactNode } from 'react'

interface SheetProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
}

/** Glass bottom sheet over a dimmed screen, with "Cancelar" on the left. */
export function Sheet({ open, title, onClose, children }: SheetProps) {
  const keyboardInset = useKeyboardInset(open)

  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ bottom: keyboardInset }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet__handle" aria-hidden="true" />
        <div className="sheet__header">
          <button type="button" className="sheet__cancel" onClick={onClose}>
            Cancelar
          </button>
          <h2 className="sheet__title">{title}</h2>
          <span aria-hidden="true" />
        </div>
        <div className="sheet__body">{children}</div>
      </div>
    </div>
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
