import { screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'

/** Types an amount ("1234.50") on the quick entry number pad. */
export async function typeAmount(user: UserEvent, amount: string) {
  const pad = screen.getByRole('group', { name: 'Teclado numérico' })
  for (const char of amount) {
    const name = char === '.' ? 'Punto decimal' : char
    await user.click(within(pad).getByRole('button', { name }))
  }
}
