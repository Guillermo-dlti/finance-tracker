import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { CardCarousel, type CarouselCard } from './CardCarousel'

// Fake accounts only.
const cards: CarouselCard[] = ['Tarjeta Prueba', 'Débito Demo', 'Agregar cuenta'].map((name) => ({
  key: name,
  name,
  ariaLabel: `${name}. Ver detalle`,
  face: <span>{name}</span>,
}))

function setup(initial = 0) {
  const onOpen = vi.fn()
  const onChange = vi.fn()
  function Harness() {
    const [active, setActive] = useState(initial)
    return (
      <CardCarousel
        cards={cards}
        activeIndex={active}
        onActiveChange={(i) => {
          onChange(i)
          setActive(i)
        }}
        onOpen={onOpen}
      />
    )
  }
  const { container } = render(<Harness />)
  const slots = Array.from(container.querySelectorAll<HTMLElement>('.card-carousel__slot'))
  return { onOpen, onChange, slots }
}

describe('CardCarousel', () => {
  it('poses the cards around the active one', () => {
    const { slots } = setup(1)
    expect(slots[1].style.transform).toBe('translate3d(0px, 0px, 0px) rotateY(0deg)')
    expect(slots[0].style.transform).toBe('translate3d(-250px, 0px, -140px) rotateY(24deg)')
    expect(slots[2].style.transform).toBe('translate3d(250px, 0px, -140px) rotateY(-24deg)')
    expect(Number(slots[1].style.zIndex)).toBeGreaterThan(Number(slots[0].style.zIndex))
  })

  it('has a tab per card that jumps to it', () => {
    const { onChange, slots } = setup()
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((t) => t.getAttribute('aria-label'))).toEqual([
      'Tarjeta Prueba',
      'Débito Demo',
      'Agregar cuenta',
    ])
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(tabs[2])
    expect(onChange).toHaveBeenCalledWith(2)
    expect(screen.getAllByRole('tab')[2]).toHaveAttribute('aria-selected', 'true')
    expect(slots[2].style.transform).toBe('translate3d(0px, 0px, 0px) rotateY(0deg)')
  })

  it('brings a card from the back to the front, and opens the front one', () => {
    const { onOpen, onChange, slots } = setup()
    fireEvent.click(slots[1])
    expect(onChange).toHaveBeenCalledWith(1)
    expect(onOpen).not.toHaveBeenCalled()
    fireEvent.click(slots[1])
    expect(onOpen).toHaveBeenCalledWith(1)
  })

  it('only the front card is focusable and announced', () => {
    setup()
    const front = screen.getByRole('button', { name: 'Tarjeta Prueba. Ver detalle' })
    expect(front).toHaveAttribute('tabindex', '0')
    expect(screen.queryByRole('button', { name: 'Débito Demo. Ver detalle' })).toBeNull()
  })

  it('moves with the arrow keys, within the ends', () => {
    const { onChange } = setup()
    const front = screen.getByRole('button', { name: 'Tarjeta Prueba. Ver detalle' })
    fireEvent.keyDown(front, { key: 'ArrowLeft' })
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.keyDown(front, { key: 'ArrowRight' })
    expect(onChange).toHaveBeenCalledWith(1)
  })
})
