import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { navigateWithTransition, routeCommitted } from './viewTransition'

const scrollTo = vi.fn()
const originalMatchMedia = window.matchMedia

beforeEach(() => {
  scrollTo.mockClear()
  window.scrollTo = scrollTo as typeof window.scrollTo
  Object.defineProperty(window, 'scrollY', { value: 240, configurable: true })
})

afterEach(() => {
  // @ts-expect-error -- jsdom has no View Transitions; tests add and remove it
  delete document.startViewTransition
  window.matchMedia = originalMatchMedia
})

describe('navigateWithTransition', () => {
  it('just navigates without View Transitions, then places the scroll', () => {
    const go = vi.fn()
    navigateWithTransition(go, 'open')
    expect(go).toHaveBeenCalledOnce()
    expect(scrollTo).not.toHaveBeenCalled()
    routeCommitted()
    expect(scrollTo).toHaveBeenCalledWith(0, 0)
    // Back to where Home was.
    navigateWithTransition(vi.fn(), 'close')
    routeCommitted()
    expect(scrollTo).toHaveBeenLastCalledWith(0, 240)
  })

  it('waits for the new route before the new snapshot', async () => {
    let finish = () => {}
    let update: Promise<void> | undefined
    const start = vi.fn((callback: () => Promise<void>) => {
      update = callback()
      return { finished: new Promise<void>((resolve) => (finish = resolve)) }
    })
    Object.assign(document, { startViewTransition: start })
    const go = vi.fn()

    navigateWithTransition(go, 'open')
    expect(go).toHaveBeenCalledOnce()
    expect(document.documentElement.dataset.transition).toBe('open')
    let settled = false
    update?.then(() => (settled = true))
    await Promise.resolve()
    expect(settled).toBe(false)

    routeCommitted()
    await update
    expect(settled).toBe(true)

    finish()
    await Promise.resolve()
    await Promise.resolve()
    expect(document.documentElement.dataset.transition).toBeUndefined()
  })

  it('skips the animation with reduced motion', () => {
    const start = vi.fn()
    Object.assign(document, { startViewTransition: start })
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as typeof window.matchMedia
    const go = vi.fn()
    navigateWithTransition(go, 'open')
    expect(go).toHaveBeenCalledOnce()
    expect(start).not.toHaveBeenCalled()
    routeCommitted()
  })
})
