import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { YearRow } from '../../lib/budget'
import { SavingsChart } from './SavingsChart'
import { savingsScale } from './savingsScale'

// Fake test data only.
const row = (month: string, savingsCents: number, goalCents: number | null, inProgress = false): YearRow => ({
  month,
  incomeCents: 0,
  spentCents: 0,
  refundCents: 0,
  costCents: 0,
  savingsCents,
  goalCents,
  inProgress,
})

const rows = [
  row('2027-01', 500000, 400000),
  row('2027-02', -120000, 400000),
  row('2027-03', 80000, null, true),
]

function Chart() {
  const [selected, setSelected] = useState('2027-03')
  return <SavingsChart rows={rows} selected={selected} onSelect={setSelected} />
}

describe('savingsScale', () => {
  it('spans from the lowest saving (or 0) to the highest saving or goal', () => {
    expect(savingsScale(rows)).toEqual({ min: -120000, max: 500000 })
    expect(savingsScale([row('2027-01', 1000, 3000)])).toEqual({ min: 0, max: 3000 })
    expect(savingsScale([row('2027-01', 0, null)])).toEqual({ min: 0, max: 1 })
  })
})

describe('SavingsChart', () => {
  it('names every month with its saving and goal', () => {
    render(<Chart />)
    const buttons = screen.getAllByRole('button')
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Enero de 2027: ahorraste $5,000.00, meta $4,000.00',
      'Febrero de 2027: gastaste $1,200.00 más de lo que entró, meta $4,000.00',
      'Marzo de 2027 (en curso): ahorraste $800.00, sin meta',
    ])
  })

  it('shows the tapped month below', async () => {
    const user = userEvent.setup()
    render(<Chart />)
    expect(screen.getByText(/en curso/, { selector: '.savings-chart__detail-month' })).toBeInTheDocument()
    await user.click(screen.getAllByRole('button')[1])
    expect(screen.getAllByRole('button')[1]).toHaveAttribute('aria-pressed', 'true')
    const detail = document.querySelector('.savings-chart__detail')!
    expect(detail).toHaveTextContent('gastaste $1,200.00 más de lo que entró · meta $4,000.00')
  })
})
