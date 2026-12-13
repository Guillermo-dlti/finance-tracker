import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ProgressBar } from './ProgressBar'

describe('ProgressBar', () => {
  it('exposes progress to assistive tech', () => {
    render(<ProgressBar value={850} max={1000} level="warning" label="Gastado" valueText="$8.50 de $10.00" />)
    const bar = screen.getByRole('progressbar', { name: 'Gastado' })
    expect(bar).toHaveAttribute('aria-valuenow', '85')
    expect(bar).toHaveAttribute('aria-valuetext', '$8.50 de $10.00')
    expect(bar).toHaveClass('progress--warning')
  })

  it('caps the fill at 100 % when overspent', () => {
    render(<ProgressBar value={1500} max={1000} level="over" label="Gastado" valueText="x" />)
    const bar = screen.getByRole('progressbar')
    expect(bar).toHaveAttribute('aria-valuenow', '100')
    expect(bar.firstElementChild).toHaveStyle({ width: '100%' })
  })

  it('handles a zero budget', () => {
    render(<ProgressBar value={0} max={0} label="Gastado" valueText="x" />)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
  })
})
