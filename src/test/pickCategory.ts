import { screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'

/** Opens the "Categoría" row's picker and chooses `name`. */
export async function pickCategory(user: UserEvent, name: string, row: HTMLElement = document.body) {
  await user.click(within(row).getByRole('button', { name: /^Categoría/ }))
  const sheet = screen.getByRole('dialog', { name: 'Categoría' })
  await user.click(within(sheet).getAllByRole('option', { name })[0])
}
