import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MonthRingCard } from './MonthRingCard'
import { monthRing, type RingTicket } from './monthRing'

// Invented amounts only: a $20,000 budget on December 17.
function ticket(costCents: number): RingTicket {
  const leftCents = 2_000_000 - costCents
  return {
    costCents,
    budgetCents: 2_000_000,
    overCents: Math.max(0, -leftCents),
    leftCents,
    daysLeft: 15,
    perDayCents: leftCents > 0 ? Math.floor(leftCents / 15) : 0,
  }
}
const ring = (costCents: number) => monthRing(ticket(costCents), '2026-12', '2026-12-17')

function mockReducedMotion(reduce: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduce, media: query }))
}

const laps = (container: HTMLElement) =>
  [...container.querySelectorAll('.month-ring__lap')].map((c) => Number(c.getAttribute('data-fraction')))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('MonthRingCard', () => {
  it('names the whole card and hides the drawing from screen readers', () => {
    mockReducedMotion(true)
    const { container } = render(<MonthRingCard ring={ring(2_100_000)} />)
    const card = screen.getByRole('img')
    expect(card.getAttribute('aria-label')?.replace(/\s/g, ' ')).toBe(
      'Diciembre, te pasaste por $1,000.00, gastaste 105% del presupuesto, vas $10,032 arriba del ritmo de hoy',
    )
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText('Te pasaste por')).toBeInTheDocument()
    expect(screen.getByText('105% del presupuesto')).toBeInTheDocument()
    expect(container.querySelector('.month-ring__lap--first')).toHaveClass('is-over')
  })

  it('draws the final value at once with reduced motion', () => {
    mockReducedMotion(true)
    const { container } = render(<MonthRingCard ring={ring(2_100_000)} />)
    const [first, second] = laps(container)
    expect(first).toBe(1)
    expect(second).toBeCloseTo(0.05)
    expect(screen.getByTestId('month-ring-pace')).toBeInTheDocument()
    expect(screen.getByText('dónde deberías ir hoy')).toBeInTheDocument()
  })

  it('fills from 0 on entering, then animates from the previous value', () => {
    mockReducedMotion(false)
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout'] })
    const { container, rerender } = render(<MonthRingCard ring={ring(900_000)} />)
    expect(laps(container)).toEqual([0, 0])

    act(() => vi.advanceTimersByTime(40))
    expect(laps(container)[0]).toBeCloseTo(0.45)
    // On entering, the second lap waits 300 ms.
    const secondLap = container.querySelector<SVGElement>('.month-ring__lap--second')!
    expect(secondLap.style.transitionDelay).toBe('300ms')

    act(() => vi.advanceTimersByTime(1500))
    rerender(<MonthRingCard ring={ring(2_200_000)} />)
    const [first, second] = laps(container)
    expect(first).toBe(1)
    expect(second).toBeCloseTo(0.1)
    expect(secondLap.style.transitionDelay).toBe('0ms')
  })
})
