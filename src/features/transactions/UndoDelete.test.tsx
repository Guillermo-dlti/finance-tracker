import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Transaction } from '../../lib/types'
import { UNDO_MS, UndoDeleteProvider } from './UndoDelete'
import { useUndoDelete, useVisibleTransactions } from './undoContext'

const mutateAsync = vi.fn(() => Promise.resolve())
vi.mock('../../data/transactions', () => ({
  useDeleteTransaction: () => ({ mutateAsync }),
}))

const deleteEmails = vi.fn(() => Promise.resolve())
vi.mock('../../data/review', () => ({
  useDeleteEmailImports: () => ({ mutateAsync: deleteEmails }),
}))

// Fake test data only.
const list = [{ id: 'a' }, { id: 'b' }] as Transaction[]

function List() {
  const { deleteWithUndo } = useUndoDelete()
  const shown = useVisibleTransactions(list)
  return (
    <ul>
      {shown.map((t) => (
        <li key={t.id}>
          {t.id}
          <button type="button" onClick={() => deleteWithUndo(t)}>
            borrar {t.id}
          </button>
        </li>
      ))}
    </ul>
  )
}

function setup() {
  render(
    <UndoDeleteProvider>
      <List />
    </UndoDeleteProvider>,
  )
}

describe('UndoDeleteProvider', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mutateAsync.mockClear()
  })
  afterEach(() => vi.useRealTimers())

  it('hides the row at once and deletes it only when the notice ends', async () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'borrar a' }))
    expect(screen.queryByText('a')).not.toBeInTheDocument()
    expect(screen.getByText('Movimiento borrado')).toBeInTheDocument()
    expect(mutateAsync).not.toHaveBeenCalled()

    await act(() => vi.advanceTimersByTimeAsync(UNDO_MS))
    expect(mutateAsync).toHaveBeenCalledWith('a')
    expect(screen.queryByText('Movimiento borrado')).not.toBeInTheDocument()
  })

  it('brings the row back with the reason when the database refuses the delete', async () => {
    mutateAsync.mockImplementationOnce(() =>
      Promise.reject({ code: '23503', message: 'this expense has payments from people linked to it' }),
    )
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'borrar a' }))
    await act(() => vi.advanceTimersByTimeAsync(UNDO_MS))
    expect(screen.getByText('a')).toBeInTheDocument()
    expect(
      screen.getByText('Este gasto tiene pagos de personas ligados. Quita primero esos pagos.'),
    ).toBeInTheDocument()
  })

  it('blames the connection when the delete fails for another reason', async () => {
    mutateAsync.mockImplementationOnce(() => Promise.reject(new Error('fetch failed')))
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'borrar a' }))
    await act(() => vi.advanceTimersByTimeAsync(UNDO_MS))
    expect(screen.getByText('No se pudo borrar. Revisa tu conexión.')).toBeInTheDocument()
  })

  it('"Deshacer" brings the row back and never deletes', async () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'borrar b' }))
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(screen.getByText('b')).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(UNDO_MS * 2))
    expect(mutateAsync).not.toHaveBeenCalled()
  })

  it('deletes several emails together under one notice, and undoes them together', async () => {
    function Emails() {
      const { deleteEmailsWithUndo } = useUndoDelete()
      const shown = useVisibleTransactions([{ id: 'e1' }, { id: 'e2' }])
      return (
        <>
          <button type="button" onClick={() => deleteEmailsWithUndo(['e1', 'e2'])}>
            borrar correos
          </button>
          {shown.map((t) => (
            <p key={t.id}>{t.id}</p>
          ))}
        </>
      )
    }
    render(
      <UndoDeleteProvider>
        <Emails />
      </UndoDeleteProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'borrar correos' }))
    expect(screen.queryByText('e1')).not.toBeInTheDocument()
    expect(screen.queryByText('e2')).not.toBeInTheDocument()
    expect(screen.getByText('2 correos borrados')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(screen.getByText('e2')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'borrar correos' }))
    await act(() => vi.advanceTimersByTimeAsync(UNDO_MS))
    expect(deleteEmails).toHaveBeenCalledTimes(1)
    expect(deleteEmails).toHaveBeenCalledWith(['e1', 'e2'])
  })

  it('offers to undo something already saved, for the same time', async () => {
    const undo = vi.fn(() => Promise.reject(new Error('offline')))
    function Saved() {
      const { offerUndo } = useUndoDelete()
      return (
        <button type="button" onClick={() => offerUndo('Movimiento confirmado', undo)}>
          confirmar
        </button>
      )
    }
    render(
      <UndoDeleteProvider>
        <Saved />
      </UndoDeleteProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'confirmar' }))
    expect(screen.getByText('Movimiento confirmado')).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(UNDO_MS))
    expect(screen.queryByText('Movimiento confirmado')).not.toBeInTheDocument()
    expect(undo).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'confirmar' }))
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Deshacer' })))
    expect(undo).toHaveBeenCalledTimes(1)
    expect(screen.getByText('No se pudo deshacer. Revisa tu conexión.')).toBeInTheDocument()
  })

  it('deletes right away when the app goes to the background', async () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'borrar a' }))
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(mutateAsync).toHaveBeenCalledWith('a')
  })
})
