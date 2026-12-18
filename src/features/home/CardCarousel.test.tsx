import { act, fireEvent, render, screen } from '@testing-library/react'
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

const FRONT = 'translateX(0px) perspective(1100px) translate3d(0px, 0px, 0px) rotateY(0deg)'

// jsdom does not scroll: the strip keeps its scrollLeft, and scrollTo jumps there.
const scrolls: { left: number; behavior?: ScrollBehavior }[] = []
beforeEach(() => {
  vi.useFakeTimers()
  scrolls.length = 0
  Object.defineProperty(HTMLElement.prototype, 'scrollLeft', {
    configurable: true,
    get() {
      return (this as { _left?: number })._left ?? 0
    },
    set(value: number) {
      ;(this as { _left?: number })._left = value
    },
  })
  HTMLElement.prototype.scrollTo = function (this: HTMLElement, options?: ScrollToOptions | number) {
    if (typeof options !== 'object') return
    scrolls.push({ left: options.left ?? 0, behavior: options.behavior })
    this.scrollLeft = options.left ?? 0
    this.dispatchEvent(new Event('scroll'))
  } as typeof HTMLElement.prototype.scrollTo
})
afterEach(() => {
  vi.useRealTimers()
  delete (HTMLElement.prototype as { scrollLeft?: number }).scrollLeft
  delete (HTMLElement.prototype as Partial<HTMLElement>).scrollTo
})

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
  // The cards (buttons) take the pose; their slots, the opacity and stacking.
  const slots = Array.from(container.querySelectorAll<HTMLElement>('.card-carousel__card'))
  const strip = container.querySelector<HTMLElement>('.card-carousel__stage')!
  /** The finger (or the momentum) leaves the strip at `left`. */
  const scrollTo = (left: number) => {
    strip.scrollLeft = left
    fireEvent.scroll(strip)
    act(() => {
      vi.advanceTimersByTime(16)
    })
  }
  /** The scroll is over, by `scrollend` or by staying still. */
  const settle = (useScrollEnd = false) =>
    act(() => {
      if (useScrollEnd) strip.dispatchEvent(new Event('scrollend'))
      else vi.advanceTimersByTime(150)
    })
  return { onOpen, onChange, slots, strip, scrollTo, settle }
}

describe('CardCarousel', () => {
  it('starts scrolled to the remembered card, without gliding, and poses the rest', () => {
    const { slots, strip } = setup(1)
    expect(scrolls).toEqual([{ left: 250, behavior: 'auto' }])
    expect(strip.scrollLeft).toBe(250)
    expect(slots[1].style.transform).toBe(FRONT)
    expect(slots[0].style.transform).toBe(
      'translateX(250px) perspective(1100px) translate3d(-250px, 0px, -140px) rotateY(24deg)',
    )
    expect(Number(slots[1].parentElement!.style.zIndex)).toBeGreaterThan(
      Number(slots[0].parentElement!.style.zIndex),
    )
    expect(slots[1].style.viewTransitionName).toBe('account-card')
    expect(slots[0].style.viewTransitionName).toBe('')
  })

  it('turns the cards as the strip scrolls, and changes card only when it stops', () => {
    const { onChange, slots, scrollTo, settle } = setup()
    scrollTo(125)
    expect(slots[0].style.transform).toBe(
      'translateX(125px) perspective(1100px) translate3d(-125px, 0px, -70px) rotateY(12deg)',
    )
    // Nobody is in front mid-way, so nothing would fly to the detail.
    expect(slots[0].style.viewTransitionName).toBe('')
    expect(slots[1].style.viewTransitionName).toBe('')
    scrollTo(250)
    expect(onChange).not.toHaveBeenCalled()
    settle()
    expect(onChange).toHaveBeenCalledWith(1)
    expect(screen.getAllByRole('tab')[1]).toHaveAttribute('aria-selected', 'true')
    expect(slots[1].style.transform).toBe(FRONT)
    // It was already there: no extra scroll.
    expect(scrolls).toEqual([])
  })

  it('takes the end of the scroll from scrollend when there is one', () => {
    const { onChange, scrollTo, settle } = setup()
    scrollTo(500)
    settle(true)
    expect(onChange).toHaveBeenCalledWith(2)
  })

  it('waits for the finger to let go before changing card', () => {
    const { onChange, strip, scrollTo, settle } = setup()
    fireEvent.touchStart(strip)
    scrollTo(250)
    settle()
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.touchEnd(strip)
    settle()
    expect(onChange).toHaveBeenCalledWith(1)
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
    expect(scrolls[0]).toEqual({ left: 500, behavior: 'smooth' })
    expect(screen.getAllByRole('tab')[2]).toHaveAttribute('aria-selected', 'true')
    act(() => {
      vi.advanceTimersByTime(16)
    })
    expect(slots[2].style.transform).toBe(FRONT)
  })

  it('brings a card from the back to the front, and opens the front one', () => {
    const { onOpen, onChange, slots } = setup()
    fireEvent.click(slots[1])
    expect(onChange).toHaveBeenCalledWith(1)
    expect(scrolls[0]).toEqual({ left: 250, behavior: 'smooth' })
    expect(onOpen).not.toHaveBeenCalled()
    fireEvent.click(slots[1])
    expect(onOpen).toHaveBeenCalledWith(1)
  })

  it('does not open the front card while the strip is still moving', () => {
    const { onOpen, scrollTo, slots } = setup()
    scrollTo(40)
    fireEvent.click(slots[0])
    expect(onOpen).not.toHaveBeenCalled()
    expect(scrolls.at(-1)).toEqual({ left: 0, behavior: 'smooth' })
  })

  it('glides without motion when motion is reduced, and stays flat', () => {
    const matchMedia = window.matchMedia
    window.matchMedia = ((query: string) => ({ matches: query.includes('reduce') })) as typeof window.matchMedia
    try {
      const { slots } = setup()
      fireEvent.click(screen.getAllByRole('tab')[1])
      expect(scrolls[0]).toEqual({ left: 250, behavior: 'auto' })
      expect(slots[0].style.transform).toBe('none')
    } finally {
      window.matchMedia = matchMedia
    }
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

