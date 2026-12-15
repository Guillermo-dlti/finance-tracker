import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { holdFor, fakeHoldTimers } from '../test/hold'
import { HOLD_MS, HoldButton } from './HoldButton'

describe('HoldButton', () => {
  beforeEach(fakeHoldTimers)
  afterEach(() => vi.useRealTimers())

  function setup() {
    const onConfirm = vi.fn()
    render(<HoldButton label="Borrar" onConfirm={onConfirm} />)
    return { onConfirm, button: screen.getByRole('button', { name: 'Borrar' }) }
  }

  it('fires once held long enough', () => {
    const { onConfirm, button } = setup()
    holdFor(button, HOLD_MS + 50)
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('letting go early does nothing and explains the gesture', () => {
    const { onConfirm, button } = setup()
    holdFor(button, 100)
    expect(onConfirm).not.toHaveBeenCalled()
    expect(screen.getByText('Mantén presionado para confirmar')).toBeInTheDocument()
  })

  it('a click alone never fires', () => {
    const { onConfirm, button } = setup()
    fireEvent.click(button)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('works holding Enter or Space', () => {
    const { onConfirm, button } = setup()
    fireEvent.keyDown(button, { key: ' ' })
    vi.advanceTimersByTime(HOLD_MS + 50)
    fireEvent.keyUp(button, { key: ' ' })
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })
})
