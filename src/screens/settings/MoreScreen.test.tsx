import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { SettingsRedirect } from '../SettingsRedirect'
import { MoreScreen } from './MoreScreen'

const counts = { pending: 3, errors: 0 }

vi.mock('../../data/review', () => ({
  usePendingReviewCount: () => ({ data: counts.pending }),
  useImportErrorCount: () => ({ data: counts.errors }),
}))

const balances = [
  { person_id: 'a', owed_to_me_cents: 30000, i_owe_cents: 0 },
  { person_id: 'b', owed_to_me_cents: 20000, i_owe_cents: 15000 },
]
vi.mock('../../data/people', () => ({ usePersonBalances: () => ({ data: balances }) }))

vi.mock('../../auth/authContext', () => ({
  useAuth: () => ({ session: { user: { email: 'persona@example.com' } } }),
}))

vi.mock('../../lib/supabase', () => ({ supabase: { auth: { signOut: vi.fn() } } }))

function setup() {
  render(
    <MemoryRouter>
      <MoreScreen />
    </MemoryRouter>,
  )
}

describe('MoreScreen', () => {
  it('lists the Gmail inboxes, the settings and the session', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'Más' })).toBeInTheDocument()
    for (const name of ['Cuentas', 'Categorías', 'Presupuesto del mes', 'Notificaciones', 'Correos de Gmail']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument()
    }
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument()
    expect(screen.getByText('Aquí aparecerán nuevas funciones')).toBeInTheDocument()
  })

  it('links to people with what they owe you and what you owe them', () => {
    setup()
    const people = screen.getByRole('link', { name: /Personas/ })
    expect(people).toHaveAttribute('href', '/mas/personas')
    expect(people).toHaveTextContent('Te deben $500.00')
    expect(people).toHaveTextContent('Le debes $150.00')
  })

  it('shows the counters only when there is something', () => {
    setup()
    const review = screen.getByRole('link', { name: 'Por revisar, 3 pendientes' })
    expect(within(review).getByText('3')).toBeInTheDocument()
    expect(review).toHaveAttribute('href', '/por-revisar')
    const emails = screen.getByRole('link', { name: 'Correos de Gmail' })
    expect(emails.querySelector('.row__badge')).toBeNull()
  })
})

function Where() {
  const { pathname, search } = useLocation()
  return <p>{pathname + search}</p>
}

describe('SettingsRedirect', () => {
  it.each([
    ['/ajustes', '/mas'],
    ['/ajustes/cuentas/nueva', '/mas/cuentas/nueva'],
    ['/ajustes/categorias?x=1', '/mas/categorias?x=1'],
  ])('sends %s to %s', (from, to) => {
    render(
      <MemoryRouter initialEntries={[from]}>
        <Routes>
          <Route path="ajustes/*" element={<SettingsRedirect />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByText(to)).toBeInTheDocument()
  })
})
