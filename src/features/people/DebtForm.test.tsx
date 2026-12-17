import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Category, DebtBalance } from '../../lib/types'
import { pickCategory } from '../../test/pickCategory'
import { typeAmount } from '../../test/typeAmount'
import { DebtForm } from './DebtForm'

// Fake test data only.
const categories = [
  { id: 'cat-food', name: 'Comida', kind: 'expense', role: null, archived: false },
  { id: 'cat-pay', name: 'Pago de deuda', kind: 'expense', role: 'debt_settlement', archived: false },
  { id: 'cat-loans', name: 'Préstamos', kind: 'expense', role: 'loans', archived: false },
] as Category[]

const mutate = vi.fn()
vi.mock('../../data/people', () => ({
  useSaveDebt: () => ({ mutate, isPending: false, error: null }),
}))

function setup(props: Partial<Parameters<typeof DebtForm>[0]> = {}) {
  const onDone = vi.fn()
  render(
    <DebtForm personId="ana" categories={categories} today="2026-12-16" onDone={onDone} {...props} />,
  )
  return { user: userEvent.setup(), onDone }
}

const save = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Guardar' }))

describe('DebtForm', () => {
  beforeEach(() => mutate.mockReset())

  it('notes what someone owes you, without touching the budget', async () => {
    const { user } = setup()
    await typeAmount(user, '500')
    await user.type(screen.getByRole('textbox', { name: 'Descripción' }), 'Préstamo de antes')
    expect(screen.getByText(/el cobro no cuenta como ingreso/)).toBeInTheDocument()
    await save(user)
    expect(mutate).toHaveBeenCalledWith(
      {
        id: undefined,
        input: {
          person_id: 'ana',
          direction: 'owed_to_me',
          i_owe_kind: null,
          amount_cents: 50000,
          description: 'Préstamo de antes',
          occurred_on: '2026-12-16',
          category_id: null,
        },
      },
      expect.anything(),
    )
  })

  it('does not save what you owe until "¿Qué fue?" has an answer', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('radio', { name: 'Le debes' }))
    await typeAmount(user, '250')
    expect(screen.getByRole('radio', { name: 'Un gasto mío' })).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByRole('radio', { name: 'Me prestaron dinero' })).toHaveAttribute('aria-checked', 'false')
    await save(user)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Elige qué fue: un gasto tuyo o dinero que te prestaron.',
    )
    expect(mutate).not.toHaveBeenCalled()
  })

  it('"Un gasto mío" needs a regular expense category and its payment counts there', async () => {
    const { user } = setup({ defaultDirection: 'i_owe' })
    await typeAmount(user, '250')
    await user.click(screen.getByRole('radio', { name: 'Un gasto mío' }))
    await save(user)
    expect(screen.getByRole('alert')).toHaveTextContent('Elige la categoría del gasto.')
    expect(mutate).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: /^Categoría/ }))
    const sheet = screen.getByRole('dialog', { name: 'Categoría' })
    expect(sheet).not.toHaveTextContent('Pago de deuda')
    expect(sheet).not.toHaveTextContent('Préstamos')
    await user.keyboard('{Escape}')
    await pickCategory(user, 'Comida')
    expect(screen.getByText(/el pago cuenta como gasto en Comida\./)).toBeInTheDocument()
    await save(user)
    expect(mutate.mock.calls[0][0].input).toMatchObject({
      direction: 'i_owe',
      i_owe_kind: 'expense',
      category_id: 'cat-food',
      amount_cents: 25000,
    })
  })

  it('"Me prestaron dinero" has no category and its payment does not count', async () => {
    const { user } = setup({ defaultDirection: 'i_owe' })
    await typeAmount(user, '1000')
    await user.click(screen.getByRole('radio', { name: 'Me prestaron dinero' }))
    expect(screen.queryByRole('button', { name: /^Categoría/ })).toBeNull()
    expect(screen.getByText(/el pago no cuenta en tu presupuesto/)).toBeInTheDocument()
    await save(user)
    expect(mutate.mock.calls[0][0].input).toMatchObject({
      direction: 'i_owe',
      i_owe_kind: 'borrowed',
      category_id: null,
      amount_cents: 100000,
    })
  })

  it('asks for an amount', async () => {
    const { user } = setup()
    await save(user)
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe un monto mayor a cero.')
  })

  it('folds the pad away while another row is used', async () => {
    const { user } = setup()
    const pad = () => screen.queryByRole('group', { name: 'Teclado numérico' })
    expect(pad()).toBeInTheDocument()
    await user.click(screen.getByRole('textbox', { name: 'Descripción' }))
    expect(pad()).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Editar monto' }))
    expect(pad()).toBeInTheDocument()
  })

  it('keeps a debt with payments from going below what was paid, and locks its kind', async () => {
    const debt = {
      id: 'd1',
      direction: 'i_owe',
      i_owe_kind: 'borrowed',
      amount_cents: 30000,
      paid_cents: 10000,
      pending_cents: 20000,
      description: null,
      occurred_on: '2026-12-01',
      category_id: null,
    } as DebtBalance
    const { user } = setup({ initial: debt })
    expect(screen.queryByRole('radio', { name: 'Te debe' })).toBeNull()
    expect(screen.queryByRole('radio', { name: 'Un gasto mío' })).toBeNull()
    expect(screen.getByText('Me prestaron dinero')).toBeInTheDocument()
    // Editing starts with the pad folded: the amount brings it out.
    expect(screen.queryByRole('group', { name: 'Teclado numérico' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Editar monto' }))
    for (let i = 0; i < 6; i++) await user.click(screen.getByRole('button', { name: 'Borrar' }))
    await typeAmount(user, '50')
    await save(user)
    expect(screen.getByRole('alert')).toHaveTextContent('No puede ser menor que lo que ya se pagó ($100.00).')
    expect(mutate).not.toHaveBeenCalled()
  })
})
