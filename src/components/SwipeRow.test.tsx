import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SwipeRow } from './SwipeRow'

/** A horizontal drag of `dx` px starting on `el` (width is 360 in jsdom). */
function swipe(el: HTMLElement, dx: number) {
  fireEvent.pointerDown(el, { clientX: 200, clientY: 50, pointerType: 'touch' })
  for (let i = 1; i <= 6; i++) {
    fireEvent.pointerMove(el, { clientX: 200 + (dx * i) / 6, clientY: 52, pointerType: 'touch' })
  }
  fireEvent.pointerUp(el, { clientX: 200 + dx, clientY: 52, pointerType: 'touch' })
}

function setup(onTrailing = vi.fn(), onTap = vi.fn()) {
  render(
    <ul>
      <SwipeRow trailing={{ label: 'Borrar', tone: 'danger', onAction: onTrailing }}>
        <button type="button" onClick={onTap}>
          fila
        </button>
      </SwipeRow>
    </ul>,
  )
  return { row: screen.getByRole('button', { name: 'fila' }), onTrailing, onTap }
}

describe('SwipeRow', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('a full swipe left runs the action once the row is gone', async () => {
    const { row, onTrailing } = setup()
    swipe(row, -260)
    expect(onTrailing).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(250))
    expect(onTrailing).toHaveBeenCalledTimes(1)
  })

  it('a short swipe leaves the button showing, and tapping it runs the action', async () => {
    const { row, onTrailing } = setup()
    swipe(row, -70)
    await act(() => vi.advanceTimersByTimeAsync(250))
    expect(onTrailing).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Borrar' }))
    await act(() => vi.advanceTimersByTimeAsync(250))
    expect(onTrailing).toHaveBeenCalledTimes(1)
  })

  it('a swipe is not a tap, and a vertical drag is not a swipe', async () => {
    const { row, onTrailing, onTap } = setup()
    swipe(row, -20)
    fireEvent.click(row)
    expect(onTap).not.toHaveBeenCalled()

    fireEvent.pointerDown(row, { clientX: 200, clientY: 50, pointerType: 'touch' })
    fireEvent.pointerMove(row, { clientX: 202, clientY: 120, pointerType: 'touch' })
    fireEvent.pointerUp(row, { clientX: 202, clientY: 120, pointerType: 'touch' })
    await act(() => vi.advanceTimersByTimeAsync(250))
    expect(onTrailing).not.toHaveBeenCalled()
    fireEvent.click(row)
    expect(onTap).toHaveBeenCalledTimes(1)
  })

  it('swiping toward a side without an action does nothing', async () => {
    const { row, onTrailing } = setup()
    swipe(row, 300)
    await act(() => vi.advanceTimersByTimeAsync(250))
    expect(onTrailing).not.toHaveBeenCalled()
  })
})
