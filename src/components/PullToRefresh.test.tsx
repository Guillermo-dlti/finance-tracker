import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PullToRefresh } from './PullToRefresh'
import { BOUNCE_MIN_SPEED, PULL_TRIGGER, bounceDistance, resist } from './pullResistance'

function setup(refreshable = true) {
  const client = new QueryClient()
  const refetch = vi.spyOn(client, 'refetchQueries').mockResolvedValue()
  render(
    <QueryClientProvider client={client}>
      <PullToRefresh refreshable={refreshable}>
        <p>contenido</p>
      </PullToRefresh>
    </QueryClientProvider>,
  )
  return refetch
}

const at = (x: number, y: number) => ({ touches: [{ clientX: x, clientY: y }] })

/** A vertical touch drag of `dy` px on the window (negative = finger up), held. */
function drag(dy: number, dx = 0, from = 400) {
  fireEvent.touchStart(window, at(100, from))
  for (let i = 1; i <= 5; i++) fireEvent.touchMove(window, at(100 + (dx * i) / 5, from + (dy * i) / 5))
}

/** The same drag, then letting go. */
function pull(dy: number, dx = 0) {
  drag(dy, dx)
  fireEvent.touchEnd(window, { touches: [] })
}

const tail = () => document.querySelector<HTMLElement>('.ptr__tail')!
/** How far past the bottom the page is stretched, in px. */
const stretch = () => parseFloat(tail().style.height) || 0

/** A page `height` px tall scrolled to `y` (jsdom has no layout). */
function page(height: number, y: number) {
  Object.defineProperty(document.documentElement, 'scrollHeight', { value: height, configurable: true })
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true, writable: true })
}

describe('bounceDistance', () => {
  it('only bounces a fast scroll, and only a little', () => {
    expect(bounceDistance(BOUNCE_MIN_SPEED / 2)).toBe(0)
    expect(bounceDistance(1)).toBeGreaterThan(0)
    expect(bounceDistance(1)).toBeLessThan(bounceDistance(2))
    expect(bounceDistance(50)).toBe(40)
  })
})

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

  it('only stretches and springs back on screens that do not reload', () => {
    const refetch = setup(false)
    const content = document.querySelector<HTMLElement>('.ptr__content')!
    const indicator = document.querySelector<HTMLElement>('.ptr__indicator')!
    drag(400)
    expect(content.style.transform).toMatch(/^translateY\([\d.]+px\)$/)
    // No arrow: nothing is going to reload.
    expect(indicator.style.getPropertyValue('--progress')).toBe('0')
    fireEvent.touchEnd(window, { touches: [] })
    expect(content.style.transform).toBe('')
    expect(refetch).not.toHaveBeenCalled()
    expect(screen.getByRole('status')).not.toHaveTextContent('Actualizando…')
  })
})

describe('PullToRefresh at the bottom', () => {
  const scrollTo = vi.fn()
  const originalMatchMedia = window.matchMedia

  beforeEach(() => {
    scrollTo.mockReset()
    window.scrollTo = scrollTo as typeof window.scrollTo
    page(2000, 2000 - window.innerHeight)
  })

  afterEach(() => {
    vi.useRealTimers()
    window.matchMedia = originalMatchMedia
    page(0, 0)
    document.body.replaceChildren()
  })

  it('stretches with the same resistance and springs back without reloading', () => {
    const refetch = setup()
    drag(-400)
    const stretched = stretch()
    expect(stretched).toBeGreaterThan(0)
    expect(stretched).toBeLessThan(120)
    // Same rubber band as the top, from where the edge was reached (the first 80 px move).
    expect(stretched).toBeCloseTo(resist(400 - 80), 1)
    expect(tail()).toHaveClass('ptr__tail--dragging')
    expect(scrollTo).toHaveBeenCalled()

    fireEvent.touchEnd(window, { touches: [] })
    expect(stretch()).toBe(0)
    expect(tail()).not.toHaveClass('ptr__tail--dragging')
    expect(refetch).not.toHaveBeenCalled()
  })

  it('stretches a short page by moving its content up, without scrolling', () => {
    // Fits the screen: nothing to scroll, as in Más or an empty Por revisar.
    page(300, 0)
    setup()
    const content = document.querySelector<HTMLElement>('.ptr__content')!
    drag(-400)
    expect(content.style.transform).toMatch(/^translateY\(-[\d.]+px\)$/)
    expect(parseFloat(content.style.transform.slice(11))).toBeCloseTo(-resist(400 - 80), 1)
    expect(stretch()).toBe(0)
    expect(scrollTo).not.toHaveBeenCalled()

    fireEvent.touchEnd(window, { touches: [] })
    expect(content.style.transform).toBe('')
    expect(content).not.toHaveClass('ptr__content--dragging')
  })

  it('works on screens that do not reload', () => {
    setup(false)
    drag(-400)
    expect(stretch()).toBeGreaterThan(0)
  })

  it('leaves sideways swipes, sheets and the bars alone', () => {
    setup()
    drag(-400, -600)
    expect(stretch()).toBe(0)
    fireEvent.touchEnd(window, { touches: [] })

    document.body.style.overflow = 'hidden'
    drag(-400)
    expect(stretch()).toBe(0)
    fireEvent.touchEnd(window, { touches: [] })
    document.body.style.overflow = ''

    const bar = document.createElement('nav')
    bar.className = 'tabbar'
    document.body.append(bar)
    fireEvent.touchStart(bar, at(100, 400))
    for (let y = 380; y >= 0; y -= 80) fireEvent.touchMove(bar, at(100, y))
    expect(stretch()).toBe(0)
  })

  it('bounces a little when a fast scroll hits the bottom, unless motion is reduced', async () => {
    vi.useFakeTimers()
    setup()
    const max = 2000 - window.innerHeight
    const flingTo = async (y: number) => {
      page(2000, max - 400)
      fireEvent.scroll(window)
      await act(() => vi.advanceTimersByTimeAsync(16))
      page(2000, y)
      fireEvent.scroll(window)
    }

    await flingTo(max)
    await act(() => vi.advanceTimersByTimeAsync(80))
    expect(stretch()).toBeGreaterThan(0)
    expect(stretch()).toBeLessThanOrEqual(40)
    await act(() => vi.advanceTimersByTimeAsync(200))
    expect(stretch()).toBe(0)
    expect(tail()).not.toHaveClass('ptr__tail--dragging')

    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as typeof window.matchMedia
    await flingTo(max)
    await act(() => vi.advanceTimersByTimeAsync(80))
    expect(stretch()).toBe(0)
  })

  it('does nothing in the middle of the page or on a page that does not scroll', () => {
    setup()
    page(2000, 300)
    drag(-400)
    expect(stretch()).toBe(0)
    fireEvent.touchEnd(window, { touches: [] })

    page(window.innerHeight, 0)
    drag(-400)
    expect(stretch()).toBe(0)
  })
})
