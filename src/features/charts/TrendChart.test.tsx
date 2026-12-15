import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { TrendPoint } from '../../lib/budget'
import { TrendChart } from './TrendChart'

const point = (month: string, incomeCents: number, costCents: number): TrendPoint => ({
  month,
  incomeCents,
  costCents,
  spentCents: costCents,
  refundCents: 0,
})

const data = [point('2026-11', 0, 0), point('2026-12', 40_000, 20_000)]

// Intl may use a narrow no-break space; compare without it.
const clean = (s: string | null | undefined) => s?.replace(/\s/g, ' ')

describe('TrendChart', () => {
  it('draws both series on one scale', () => {
    const { container } = render(<TrendChart data={data} selected="2026-12" onSelect={() => {}} />)
    const dec = container.querySelectorAll('.trend__month')[1]
    expect(dec.querySelector<HTMLElement>('.trend__bar--income')!.style.height).toBe('100%')
    expect(dec.querySelector<HTMLElement>('.trend__bar--cost')!.style.height).toBe('50%')
  })

  it('names each month with its amounts and marks the selected one', () => {
    render(<TrendChart data={data} selected="2026-12" onSelect={() => {}} />)
    const dec = screen.getByRole('button', { name: /^Diciembre/ })
    expect(clean(dec.getAttribute('aria-label'))).toContain('ingresos $400.00, te costó $200.00')
    expect(dec).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /^Noviembre/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('shows the amounts of the selected month below, with a two-key legend', () => {
    const { container } = render(
      <TrendChart data={data} selected="2026-12" onSelect={() => {}} />,
    )
    const detail = container.querySelector('.trend__detail')!
    expect(clean(detail.textContent)).toContain('Ingresos$400.00')
    expect(clean(detail.textContent)).toContain('Balance$200.00')
    expect(container.querySelectorAll('.chart-legend__key')).toHaveLength(2)
  })

  it('selects a month when tapped', () => {
    const onSelect = vi.fn()
    render(<TrendChart data={data} selected="2026-12" onSelect={onSelect} />)
    fireEvent.click(screen.getByRole('button', { name: /^Noviembre/ }))
    expect(onSelect).toHaveBeenCalledWith('2026-11')
  })
})
