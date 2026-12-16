import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SwitchRow } from './SwitchRow'

describe('SwitchRow', () => {
  it('is a labelled switch that reports its new state', async () => {
    const onChange = vi.fn()
    render(<SwitchRow title="Presupuesto" subtitle="Al llegar al 80 %" checked={false} onChange={onChange} />)
    const toggle = screen.getByRole('switch', { name: 'Presupuesto' })
    expect(toggle).not.toBeChecked()
    expect(toggle).toHaveAccessibleDescription('Al llegar al 80 %')
    await userEvent.click(toggle)
    expect(onChange).toHaveBeenCalledWith(true)
  })

  it('toggles from anywhere on the row', async () => {
    const onChange = vi.fn()
    render(<SwitchRow title="Inicio de mes" checked onChange={onChange} />)
    await userEvent.click(screen.getByText('Inicio de mes'))
    expect(onChange).toHaveBeenCalledWith(false)
  })

  it('does nothing while disabled', async () => {
    const onChange = vi.fn()
    render(<SwitchRow title="Semanal" checked onChange={onChange} disabled />)
    await userEvent.click(screen.getByRole('switch'))
    expect(onChange).not.toHaveBeenCalled()
  })
})
