import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SegmentedControl } from './SegmentedControl'

const options = [
  { value: 'cost', label: 'Te costó' },
  { value: 'spent', label: 'Gastaste' },
  { value: 'refunds', label: 'Reembolsos' },
] as const

function renderControl(value: (typeof options)[number]['value'] | null = 'cost') {
  const onChange = vi.fn()
  render(<SegmentedControl label="Qué mostrar" options={options} value={value} onChange={onChange} />)
  return onChange
}

describe('SegmentedControl', () => {
  it('is a radio group with the chosen option checked', () => {
    renderControl()
    expect(screen.getByRole('radiogroup', { name: 'Qué mostrar' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Te costó' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: 'Gastaste' })).toHaveAttribute('aria-checked', 'false')
    // Only the chosen one is in the tab order.
    expect(screen.getByRole('radio', { name: 'Te costó' })).toHaveAttribute('tabindex', '0')
    expect(screen.getByRole('radio', { name: 'Gastaste' })).toHaveAttribute('tabindex', '-1')
  })

  it('chooses a tapped option, and does nothing for the chosen one', async () => {
    const onChange = renderControl()
    const user = userEvent.setup()
    await user.click(screen.getByRole('radio', { name: 'Reembolsos' }))
    expect(onChange).toHaveBeenCalledWith('refunds')
    onChange.mockClear()
    await user.click(screen.getByRole('radio', { name: 'Te costó' }))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('moves with the arrow keys and wraps around', async () => {
    const onChange = renderControl('spent')
    const user = userEvent.setup()
    screen.getByRole('radio', { name: 'Gastaste' }).focus()
    await user.keyboard('{ArrowRight}')
    expect(onChange).toHaveBeenLastCalledWith('refunds')
    expect(screen.getByRole('radio', { name: 'Reembolsos' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(onChange).toHaveBeenLastCalledWith('cost')
    await user.keyboard('{ArrowLeft}')
    expect(onChange).toHaveBeenLastCalledWith('refunds')
  })

  it('with nothing chosen, checks none and lets Tab reach the first option', () => {
    renderControl(null)
    for (const radio of screen.getAllByRole('radio')) {
      expect(radio).toHaveAttribute('aria-checked', 'false')
    }
    expect(screen.getByRole('radio', { name: 'Te costó' })).toHaveAttribute('tabindex', '0')
  })

  describe('scrub', () => {
    // jsdom has no layout: three options of 100 px after 4 px of padding.
    beforeEach(() => {
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        return this.classList.contains('seg__option') ? 100 : 0
      })
      vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        if (!this.classList.contains('seg__option')) return 0
        return 4 + Array.from(this.parentElement!.querySelectorAll('.seg__option')).indexOf(this) * 100
      })
    })
    afterEach(() => vi.restoreAllMocks())

    const pointer = (clientX: number, clientY = 20) => ({
      pointerId: 1,
      isPrimary: true,
      button: 0,
      clientX,
      clientY,
    })

    it('follows the finger from the lens and reports only on release', () => {
      const onChange = renderControl('cost')
      const group = screen.getByRole('radiogroup')
      fireEvent.pointerDown(group, pointer(50))
      expect(group).toHaveAttribute('data-scrubbing')
      fireEvent.pointerMove(group, pointer(150))
      // The option under the finger lights up, but nothing is chosen yet.
      expect(screen.getByRole('radio', { name: 'Gastaste' })).toHaveAttribute('data-lit')
      fireEvent.pointerMove(group, pointer(260))
      expect(screen.getByRole('radio', { name: 'Reembolsos' })).toHaveAttribute('data-lit')
      expect(onChange).not.toHaveBeenCalled()
      fireEvent.pointerUp(group, pointer(260))
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange).toHaveBeenCalledWith('refunds')
      expect(group).not.toHaveAttribute('data-scrubbing')
    })

    it('starts from anywhere once the drag goes sideways', () => {
      const onChange = renderControl('cost')
      const group = screen.getByRole('radiogroup')
      fireEvent.pointerDown(group, pointer(250))
      expect(group).not.toHaveAttribute('data-scrubbing')
      fireEvent.pointerMove(group, pointer(230))
      expect(group).toHaveAttribute('data-scrubbing')
      fireEvent.pointerUp(group, pointer(140))
      expect(onChange).toHaveBeenCalledWith('spent')
    })

    it('lets a vertical drag scroll, choosing nothing', () => {
      const onChange = renderControl('cost')
      const group = screen.getByRole('radiogroup')
      fireEvent.pointerDown(group, pointer(250, 20))
      fireEvent.pointerMove(group, pointer(252, 60))
      fireEvent.pointerMove(group, pointer(150, 70))
      fireEvent.pointerUp(group, pointer(150, 70))
      expect(group).not.toHaveAttribute('data-scrubbing')
      expect(onChange).not.toHaveBeenCalled()
    })

    it('goes back as it was when the browser takes the gesture', () => {
      const onChange = renderControl('cost')
      const group = screen.getByRole('radiogroup')
      fireEvent.pointerDown(group, pointer(50))
      fireEvent.pointerMove(group, pointer(250))
      fireEvent.pointerCancel(group, pointer(250))
      expect(group).not.toHaveAttribute('data-scrubbing')
      expect(screen.getByRole('radio', { name: 'Te costó' })).toHaveAttribute('data-lit')
      expect(onChange).not.toHaveBeenCalled()
    })
  })
})
