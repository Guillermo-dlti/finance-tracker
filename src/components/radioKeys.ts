import type { KeyboardEvent } from 'react'

/**
 * Arrow keys in a radio group: move to the previous / next radio and choose
 * it, like native radio buttons. Only the chosen radio is in the tab order.
 */
export function radioKeyDown(event: KeyboardEvent<HTMLElement>) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
  if (!step) return
  const radios = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not(:disabled)'),
  )
  const index = radios.indexOf(document.activeElement as HTMLElement)
  if (index === -1) return
  event.preventDefault()
  const next = radios[(index + step + radios.length) % radios.length]
  next.focus()
  next.click()
}

/** tabIndex of a radio: the chosen one, or the first if none is chosen. */
export function radioTabIndex(checked: boolean, index: number, anyChecked: boolean): number {
  return checked || (!anyChecked && index === 0) ? 0 : -1
}
