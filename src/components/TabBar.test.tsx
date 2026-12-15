import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { TabBar } from './TabBar'

function setup(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <TabBar />
    </MemoryRouter>,
  )
}

const current = () =>
  screen.getAllByRole('link').filter((l) => l.getAttribute('aria-current') === 'page')

describe('TabBar', () => {
  it('has four tabs: no "Por revisar" and no "Gráficas"', () => {
    setup('/')
    expect(screen.getAllByRole('link').map((l) => l.textContent)).toEqual([
      'Inicio',
      'Movimientos',
      'Presupuesto',
      'Ajustes',
    ])
  })

  it.each([
    ['/', 'Inicio'],
    ['/por-revisar', 'Inicio'],
    ['/movimientos', 'Movimientos'],
    ['/presupuesto', 'Presupuesto'],
    ['/presupuesto/editar', 'Presupuesto'],
    ['/ajustes', 'Ajustes'],
    ['/ajustes/categorias', 'Ajustes'],
  ])('on %s marks %s as the current tab', (path, tab) => {
    setup(path)
    expect(current().map((l) => l.textContent)).toEqual([tab])
  })
})
