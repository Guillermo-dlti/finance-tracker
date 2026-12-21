import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Sheet } from './Sheet'

function Stacked({ onCloseBottom }: { onCloseBottom: () => void }) {
  const [top, setTop] = useState(false)
  return (
    <Sheet open title="Abajo" onClose={onCloseBottom}>
      <button type="button" onClick={() => setTop(true)}>
        Abrir
      </button>
      <Sheet open={top} title="Arriba" onClose={() => setTop(false)}>
        contenido
      </Sheet>
    </Sheet>
  )
}

describe('Sheet', () => {
  it('Escape closes only the sheet on top', async () => {
    const onCloseBottom = vi.fn()
    render(<Stacked onCloseBottom={onCloseBottom} />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Abrir' }))
    expect(screen.getByRole('dialog', { name: 'Arriba' })).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onCloseBottom).not.toHaveBeenCalled()
    expect(await screen.findByRole('dialog', { name: 'Abajo' })).toBeInTheDocument()
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Arriba' })).toBeNull())

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onCloseBottom).toHaveBeenCalledTimes(1)
  })

  it('a tap on "Cancelar" in the draggable header still closes', async () => {
    const onClose = vi.fn()
    render(
      <Sheet open title="Hoja" onClose={onClose}>
        x
      </Sheet>,
    )
    await userEvent.setup().click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('locks the page while any sheet is open, and unlocks it when the last closes', () => {
    // Both sheets get a new onClose on every render, as on a person's screen.
    const view = (top: boolean, bottom = true) => (
      <>
        <Sheet open={bottom} title="Abajo" onClose={() => {}}>
          x
        </Sheet>
        <Sheet open={top} title="Arriba" onClose={() => {}}>
          y
        </Sheet>
      </>
    )
    const { rerender } = render(view(true))
    expect(document.body.style.overflow).toBe('hidden')
    rerender(view(true))
    rerender(view(true))
    rerender(view(false))
    expect(document.body.style.overflow).toBe('hidden')
    rerender(view(false, false))
    expect(document.body.style.overflow).toBe('')
  })
})
