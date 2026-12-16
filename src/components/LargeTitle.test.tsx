import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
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

  describe('compact bar back link', () => {
    afterEach(() => vi.unstubAllGlobals())

    /** Renders with the label `labelWidth` px wide and its side of the bar `sideWidth` px. */
    function renderWith(labelWidth: number, sideWidth: number) {
      vi.stubGlobal(
        'ResizeObserver',
        class {
          observe() {}
          disconnect() {}
        },
      )
      vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
        return this.classList.contains('nav-bar__back-label') ? labelWidth : 0
      })
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
        return this.classList.contains('nav-bar__side') ? sideWidth : 0
      })
      render(
        <MemoryRouter>
          <LargeTitle title="Editar presupuesto" back={{ to: '/presupuesto', label: 'Presupuesto' }} />
        </MemoryRouter>,
      )
      return document.querySelector('.nav-bar')!
    }

    afterEach(() => vi.restoreAllMocks())

    it('keeps the label when it fits beside the title', () => {
      expect(renderWith(80, 120)).not.toHaveAttribute('data-back-short')
    })

    it('shows only the chevron when the label would run under the title', () => {
      const bar = renderWith(100, 110)
      expect(bar).toHaveAttribute('data-back-short')
      // Still named for screen readers.
      expect(screen.getAllByRole('link', { name: 'Volver a Presupuesto', hidden: true })).toHaveLength(2)
    })
  })
})
