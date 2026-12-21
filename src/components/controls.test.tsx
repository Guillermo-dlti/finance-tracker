import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { GroupedSection } from './GroupedSection'
import { ListRow } from './ListRow'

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
