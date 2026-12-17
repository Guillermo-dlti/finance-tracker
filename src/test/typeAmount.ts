import { screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'

/**
 * Types an amount ("1234.50") on the quick entry number pad, touching the big
 * amount first when the pad is folded away.
 */
export async function typeAmount(user: UserEvent, amount: string) {
  if (!screen.queryByRole('group', { name: 'Teclado numérico' })) {
    await user.click(screen.getByRole('button', { name: 'Editar monto' }))
  }
  const pad = screen.getByRole('group', { name: 'Teclado numérico' })
  for (const char of amount) {
    const name = char === '.' ? 'Punto decimal' : char
    await user.click(within(pad).getByRole('button', { name }))
  }
}
