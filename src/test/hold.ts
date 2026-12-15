import { act, fireEvent } from '@testing-library/react'
import { vi } from 'vitest'

/** Fake timers that also drive requestAnimationFrame and performance.now. */
export function fakeHoldTimers() {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'],
  })
}

/** Presses `button`, keeps it down for `ms`, then lets go. */
export function holdFor(button: HTMLElement, ms: number) {
  fireEvent.pointerDown(button, { pointerType: 'touch' })
  act(() => {
    vi.advanceTimersByTime(ms)
  })
  fireEvent.pointerUp(button, { pointerType: 'touch' })
}
