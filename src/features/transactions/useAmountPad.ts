import { useId, useState } from 'react'

/**
 * Whether quick entry's number pad is out. It is only out while the amount is
 * being typed: touching any row below folds it away so the form gets the
 * whole sheet, and touching the big amount brings it back.
 */
export function useAmountPad(startOpen: boolean) {
  const [open, setOpen] = useState(startOpen)
  const padId = useId()

  function show() {
    // The system keyboard (Descripción, a share's amount) gives way to the pad.
    const active = document.activeElement
    if (active instanceof HTMLElement && active.matches('input, textarea, select')) active.blur()
    setOpen(true)
  }

  const hide = () => setOpen(false)

  return {
    open,
    padId,
    show,
    hide,
    /** For the scrolling rows: a tap or a focus there folds the pad. */
    rowsProps: { onClick: hide, onFocus: hide },
  }
}
