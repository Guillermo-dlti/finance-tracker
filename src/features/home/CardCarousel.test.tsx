import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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

describe('CardCarousel drag', () => {
  let now = 0
  beforeEach(() => {
    now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => now)
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  /** Presses the stage and moves `dx` in steps of `ms` each, then lets go. */
  function swipe(root: HTMLElement, dx: number, { steps = 5, ms = 40, dy = 0, release = true } = {}) {
    fireEvent.pointerDown(root, { pointerId: 1, clientX: 200, clientY: 300, button: 0 })
    for (let i = 1; i <= steps; i++) {
      now += ms
      fireEvent.pointerMove(root, {
        pointerId: 1,
        clientX: 200 + (dx * i) / steps,
        clientY: 300 + (dy * i) / steps,
      })
    }
    if (release) fireEvent.pointerUp(root, { pointerId: 1 })
  }

  const rootOf = (slots: HTMLElement[]) => slots[0].closest('.card-carousel') as HTMLElement

  it('changes card when dragged past 60 px', () => {
    const { onChange, slots } = setup()
    swipe(rootOf(slots), -100)
    expect(onChange).toHaveBeenCalledWith(1)
    expect(slots[1].style.transform).toBe('translate3d(0px, 0px, 0px) rotateY(0deg)')
  })

  it('goes back to the same card after a short, slow drag', () => {
    const { onChange, slots } = setup(1)
    swipe(rootOf(slots), 40, { steps: 4, ms: 200 })
    expect(onChange).not.toHaveBeenCalled()
    expect(slots[1].style.transform).toBe('translate3d(0px, 0px, 0px) rotateY(0deg)')
  })

  it('changes card on a short, fast flick', () => {
    const { onChange, slots } = setup(1)
    swipe(rootOf(slots), 40, { steps: 4, ms: 10 })
    expect(onChange).toHaveBeenCalledWith(0)
  })

  it('stays on the first card when pulled past it', () => {
    const { onChange, slots } = setup()
    swipe(rootOf(slots), 200)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('marks itself as dragging only while a sideways drag lasts', () => {
    const { slots } = setup()
    const root = rootOf(slots)
    swipe(root, -50, { release: false })
    expect(root).toHaveAttribute('data-dragging')
    fireEvent.pointerUp(root, { pointerId: 1 })
    expect(root).not.toHaveAttribute('data-dragging')
  })

  it('leaves a vertical move to the page', () => {
    const { onChange, slots } = setup()
    const root = rootOf(slots)
    swipe(root, -20, { dy: 120 })
    expect(root).not.toHaveAttribute('data-dragging')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('does not open the card a drag ends on', () => {
    const { onOpen, slots } = setup()
    swipe(rootOf(slots), -30, { ms: 200 })
    fireEvent.click(slots[0])
    expect(onOpen).not.toHaveBeenCalled()
    // The next tap is a tap again.
    fireEvent.pointerDown(slots[0], { pointerId: 2, clientX: 200, clientY: 300 })
    fireEvent.pointerUp(slots[0], { pointerId: 2 })
    fireEvent.click(slots[0])
    expect(onOpen).toHaveBeenCalledWith(0)
  })
})
