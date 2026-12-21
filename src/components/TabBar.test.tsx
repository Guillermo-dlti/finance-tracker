import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { TabBar } from './TabBar'

function setup(path: string, state?: unknown) {
  render(
    <MemoryRouter initialEntries={[{ pathname: path, state }]}>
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
      'Más',
    ])
  })

  it.each([
    ['/', 'Inicio'],
    ['/por-revisar', 'Inicio'],
    ['/movimientos', 'Movimientos'],
    ['/presupuesto', 'Presupuesto'],
    ['/presupuesto/editar', 'Presupuesto'],
    ['/mas', 'Más'],
    ['/mas/categorias', 'Más'],
    ['/mas/correos', 'Más'],
  ])('on %s marks %s as the current tab', (path, tab) => {
    setup(path)
    expect(current().map((l) => l.textContent)).toEqual([tab])
  })

  it('keeps "Más" current when the review inbox was opened from it', () => {
    setup('/por-revisar', { from: '/mas' })
    expect(current().map((l) => l.textContent)).toEqual(['Más'])
  })

  it('stays a list of links and lets a tap navigate', () => {
    setup('/')
    expect(screen.getByRole('navigation', { name: 'Secciones' })).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'Presupuesto' }))
    expect(current().map((l) => l.textContent)).toEqual(['Presupuesto'])
  })

  it('does not navigate or swell on a plain press', () => {
    setup('/')
    const nav = screen.getByRole('navigation', { name: 'Secciones' })
    fireEvent.pointerDown(nav, { pointerId: 1, isPrimary: true, button: 0, clientX: 20, clientY: 20 })
    expect(nav.hasAttribute('data-scrubbing')).toBe(false)
    expect(current().map((l) => l.textContent)).toEqual(['Inicio'])
  })
})
