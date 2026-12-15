import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { LargeTitle } from './LargeTitle'

describe('LargeTitle', () => {
  it('starts expanded: one heading, one back link and the compact bar hidden', () => {
    render(
      <MemoryRouter>
        <LargeTitle title="Cuentas" back={{ to: '/mas', label: 'Más' }} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Cuentas' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Volver a Más' })).toHaveLength(1)
    const bar = document.querySelector('.nav-bar')!
    expect(bar).toHaveAttribute('aria-hidden')
    expect(bar.closest('.large-title-block')).not.toHaveAttribute('data-collapsed')
  })
})
