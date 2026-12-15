import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ChipGroup } from './ChipGroup'
import { GroupedSection } from './GroupedSection'
import { ListRow } from './ListRow'
import { SegmentedControl } from './SegmentedControl'

const options = [
  { value: 'a', label: 'Resumen' },
  { value: 'b', label: 'Gráficas' },
]

describe('SegmentedControl and ChipGroup', () => {
  it.each([
    ['SegmentedControl', SegmentedControl],
    ['ChipGroup', ChipGroup],
  ])('%s marks the chosen option and reports a new choice', async (_, Control) => {
    const onChange = vi.fn()
    render(<Control label="Vista" options={options} value="a" onChange={onChange} />)
    const group = screen.getByRole('group', { name: 'Vista' })
    expect(group).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Resumen' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Gráficas' })).toHaveAttribute('aria-pressed', 'false')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Gráficas' }))
    expect(onChange).toHaveBeenCalledWith('b')
  })
})

describe('GroupedSection and ListRow', () => {
  it('renders a titled group of rows; a row with a destination is a link', () => {
    render(
      <MemoryRouter>
        <GroupedSection title="Cuentas" action={{ label: 'Ver todos', to: '/movimientos' }}>
          <ListRow title="Efectivo" subtitle="Disponible" value="$10.00" to="/cuentas/1" />
          <ListRow title="Sin destino" value="$0.00" />
        </GroupedSection>
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Cuentas' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver todos' })).toHaveAttribute('href', '/movimientos')
    expect(screen.getByRole('link', { name: /Efectivo/ })).toHaveAttribute('href', '/cuentas/1')
    expect(screen.queryByRole('link', { name: /Sin destino/ })).not.toBeInTheDocument()
  })
})
