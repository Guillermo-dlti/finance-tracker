import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { MonthStepper } from './MonthStepper'

const useMonthsWithData = vi.fn((year: number, source: string, enabled: boolean) => {
  void source
  void enabled
  return { data: year === 2026 ? new Set(['2026-03']) : undefined }
})
vi.mock('../data/totals', () => ({
  useMonthsWithData: (year: number, source: string, enabled: boolean) =>
    useMonthsWithData(year, source, enabled),
}))

function setup(props: { month?: string; min?: string; max?: string } = {}) {
  const onChange = vi.fn()
  render(<MonthStepper month={props.month ?? '2026-12'} onChange={onChange} {...props} />)
  return { onChange, user: userEvent.setup() }
}

const pointer = (clientX: number, clientY = 20) => ({
  pointerId: 1,
  isPrimary: true,
  button: 0,
  clientX,
  clientY,
})

describe('MonthStepper', () => {
  it('names the month and steps with the arrows', async () => {
    const { onChange, user } = setup()
    expect(screen.getByRole('button', { name: 'Diciembre 2026, cambiar mes' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(onChange).toHaveBeenLastCalledWith('2026-11')
    await user.click(screen.getByRole('button', { name: 'Mes siguiente' }))
    expect(onChange).toHaveBeenLastCalledWith('2027-01')
  })

  it('disables the arrows at the limits', () => {
    setup({ max: '2026-12' })
    expect(screen.getByRole('button', { name: 'Mes siguiente' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Mes anterior' })).toBeEnabled()
  })

  it('shows a single month without the sheet', () => {
    setup({ min: '2026-12', max: '2026-12' })
    expect(screen.getByRole('group', { name: 'Diciembre 2026' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /cambiar mes/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Mes anterior' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Mes siguiente' })).toBeDisabled()
  })

  it('changes the month only when a drag is let go', () => {
    const { onChange } = setup()
    const window = screen.getByRole('button', { name: /cambiar mes/ })
    fireEvent.pointerDown(window, pointer(100))
    fireEvent.pointerMove(window, pointer(120))
    fireEvent.pointerMove(window, pointer(160))
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.pointerUp(window, pointer(160))
    expect(onChange).toHaveBeenCalledWith('2026-11')
    // The click that ends the drag does not open the sheet.
    fireEvent.click(window)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('springs back from a short drag and leaves vertical ones to the page', () => {
    const { onChange } = setup()
    const window = screen.getByRole('button', { name: /cambiar mes/ })
    // jsdom can't set event times, so keep it under the flick distance too.
    fireEvent.pointerDown(window, pointer(100))
    fireEvent.pointerMove(window, pointer(93))
    fireEvent.pointerUp(window, pointer(93))
    fireEvent.pointerDown(window, pointer(100))
    fireEvent.pointerMove(window, pointer(102, 60))
    fireEvent.pointerMove(window, pointer(20, 70))
    fireEvent.pointerUp(window, pointer(20, 70))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('picks a month from the sheet', async () => {
    const { onChange, user } = setup({ max: '2026-12' })
    await user.click(screen.getByRole('button', { name: /cambiar mes/ }))
    const sheet = screen.getByRole('dialog', { name: 'Elige un mes' })
    expect(within(sheet).getByRole('button', { name: 'diciembre 2026' })).toHaveAttribute(
      'aria-current',
      'date',
    )
    expect(within(sheet).getByRole('button', { name: 'marzo 2026, con movimientos' })).toBeEnabled()
    expect(within(sheet).getByRole('button', { name: 'Año siguiente' })).toBeDisabled()

    await user.click(within(sheet).getByRole('button', { name: 'Año anterior' }))
    expect(within(sheet).getByText('2025')).toBeInTheDocument()
    expect(useMonthsWithData).toHaveBeenLastCalledWith(2025, 'movements', true)
    await user.click(within(sheet).getByRole('button', { name: 'agosto 2025' }))
    expect(onChange).toHaveBeenCalledWith('2025-08')
  })
})
