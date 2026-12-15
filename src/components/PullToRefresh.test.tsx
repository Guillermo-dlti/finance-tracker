import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PullToRefresh } from './PullToRefresh'
import { PULL_TRIGGER, resist } from './pullResistance'

function setup(enabled = true) {
  const client = new QueryClient()
  const refetch = vi.spyOn(client, 'refetchQueries').mockResolvedValue()
  render(
    <QueryClientProvider client={client}>
      <PullToRefresh enabled={enabled}>
        <p>contenido</p>
      </PullToRefresh>
    </QueryClientProvider>,
  )
  return refetch
}

/** A vertical touch drag of `dy` px on the window. */
function pull(dy: number, dx = 0) {
  const at = (x: number, y: number) => ({ touches: [{ clientX: x, clientY: y }] })
  fireEvent.touchStart(window, at(100, 100))
  for (let i = 1; i <= 5; i++) fireEvent.touchMove(window, at(100 + (dx * i) / 5, 100 + (dy * i) / 5))
  fireEvent.touchEnd(window, { touches: [] })
}

describe('resist', () => {
  it('follows the finger at first and never passes the maximum', () => {
    expect(resist(-10)).toBe(0)
    expect(resist(20)).toBeGreaterThan(13)
    expect(resist(160)).toBeGreaterThan(PULL_TRIGGER)
    expect(resist(2000)).toBeLessThan(120)
  })
})

describe('PullToRefresh', () => {
  afterEach(() => vi.useRealTimers())

  it('reloads the queries on screen after a long pull, and shows it', async () => {
    vi.useFakeTimers()
    const refetch = setup()
    pull(400)
    expect(refetch).toHaveBeenCalledWith({ type: 'active' })
    expect(screen.getByRole('status')).toHaveTextContent('Actualizando…')
    await act(() => vi.advanceTimersByTimeAsync(700))
    expect(screen.getByRole('status')).not.toHaveTextContent('Actualizando…')
  })

  it('does nothing on a short pull, a sideways swipe or when disabled', () => {
    const refetch = setup()
    pull(60)
    pull(400, 600)
    expect(refetch).not.toHaveBeenCalled()
  })

  it('stays off on screens without it', () => {
    const refetch = setup(false)
    pull(400)
    expect(refetch).not.toHaveBeenCalled()
  })
})
