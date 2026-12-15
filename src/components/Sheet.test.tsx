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
})
