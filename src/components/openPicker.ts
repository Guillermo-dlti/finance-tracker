import type { MouseEvent } from 'react'

/**
 * Desktop browsers only open a date or month picker from its hidden icon;
 * an invisible input laid over a pill or row has to ask for it.
 */
export function openPicker(event: MouseEvent<HTMLInputElement>) {
  try {
    event.currentTarget.showPicker?.()
  } catch {
    // Not supported: the input keeps its default behaviour.
  }
}
