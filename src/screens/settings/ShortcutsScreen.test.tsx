import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account } from '../../lib/types'
import { fakeHoldTimers, holdFor } from '../../test/hold'
import { HOLD_MS } from '../../components/HoldButton'
import { ShortcutsScreen } from './ShortcutsScreen'

// Invented data only; the token is fake.
const FAKE_TOKEN = `stk_${'0f'.repeat(32)}`

const account = (id: string, name: string, extra: Partial<Account> = {}): Account => ({
  id,
  user_id: 'u1',
  name,
  type: 'credit',
  initial_balance_cents: 0,
  last_four: [],
  statement_day: 4,
  archived: false,
  created_at: '',
  updated_at: '',
  ...extra,
})
const accounts = [account('acc-credit', 'TDC de prueba'), account('acc-debit', 'Débito de prueba', { type: 'debit' })]

const mocks = vi.hoisted(() => ({
  tokens: [] as { id: string; label: string; created_at: string; last_used_at: string | null }[],
  cards: [] as { id: string; card_name: string; account_id: string }[],
  seen: [] as string[],
  create: vi.fn(),
  created: undefined as string | undefined,
  revoke: vi.fn(),
  save: vi.fn(),
  remove: vi.fn(),
  copy: vi.fn(async () => true),
}))

vi.mock('../../data/shortcuts', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../data/shortcuts')>()
  const idle = { isPending: false, error: null }
  return {
    cardKey: original.cardKey,
    findWalletCard: original.findWalletCard,
    ingestEndpoint: () => 'https://example.invalid/functions/v1/ingest-event',
    useApiTokens: () => ({ ...idle, data: mocks.tokens, refetch: vi.fn() }),
    useWalletCards: () => ({ ...idle, data: mocks.cards, refetch: vi.fn() }),
    useSeenWalletCards: () => ({ data: mocks.seen }),
    useCreateApiToken: () => ({ ...idle, mutate: mocks.create, data: mocks.created }),
    useRevokeApiToken: () => ({ ...idle, mutate: mocks.revoke }),
    useSaveWalletCard: () => ({ ...idle, mutate: mocks.save }),
    useDeleteWalletCard: () => ({ ...idle, mutate: mocks.remove }),
  }
})

vi.mock('../../data/lookups', () => ({
  useLookups: () => ({
    accounts: { data: accounts },
    accountsById: new Map(accounts.map((a) => [a.id, a])),
  }),
}))

vi.mock('../../lib/share', () => ({ copyText: mocks.copy }))

function setup() {
  render(
    <MemoryRouter>
      <ShortcutsScreen />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  mocks.tokens = []
  mocks.cards = []
  mocks.seen = []
  mocks.created = undefined
  vi.clearAllMocks()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('ShortcutsScreen', () => {
  it('lists the active tokens with when they were last used', () => {
    mocks.tokens = [
      { id: 't1', label: 'iPhone', created_at: '2027-01-02T18:00:00Z', last_used_at: '2027-01-05T18:00:00Z' },
      { id: 't2', label: 'iPad', created_at: '2027-01-03T18:00:00Z', last_used_at: null },
    ]
    setup()
    expect(screen.getByText('Creado 2 ene · último uso 5 ene')).toBeInTheDocument()
    expect(screen.getByText('Creado 3 ene · sin usar')).toBeInTheDocument()
  })

  it('creates a token with a name', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByRole('button', { name: 'Crear token' }))
    const sheet = screen.getByRole('dialog')
    const name = within(sheet).getByRole('textbox', { name: 'Nombre' })
    await user.clear(name)
    await user.type(name, '  iPhone de prueba ')
    await user.click(within(sheet).getByRole('button', { name: 'Crear token' }))
    expect(mocks.create).toHaveBeenCalledWith('iPhone de prueba')
  })

  it('shows the new token once, with a button to copy it and a warning', async () => {
    mocks.created = FAKE_TOKEN
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByRole('button', { name: 'Crear token' }))
    const sheet = screen.getByRole('dialog')
    expect(within(sheet).getByTestId('new-token')).toHaveTextContent(FAKE_TOKEN)
    expect(within(sheet).getByText(/no se vuelve a mostrar/)).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Copiar token' }))
    expect(mocks.copy).toHaveBeenCalledWith(FAKE_TOKEN)
    expect(within(sheet).getByRole('button', { name: 'Copiado' })).toBeInTheDocument()
  })

  it('revokes a token only after holding the button', async () => {
    mocks.tokens = [{ id: 't1', label: 'iPhone', created_at: '2027-01-02T18:00:00Z', last_used_at: null }]
    setup()
    await userEvent.setup().click(screen.getByRole('button', { name: /iPhone/ }))
    fakeHoldTimers()
    const revoke = within(screen.getByRole('dialog')).getByRole('button', { name: /Revocar token/ })
    holdFor(revoke, HOLD_MS / 2)
    expect(mocks.revoke).not.toHaveBeenCalled()
    holdFor(revoke, HOLD_MS + 50)
    expect(mocks.revoke).toHaveBeenCalledWith('t1', expect.anything())
  })

  it('maps Wallet cards to accounts and offers the names that arrived without one', async () => {
    mocks.cards = [{ id: 'c1', card_name: 'Tarjeta de Prueba', account_id: 'acc-credit' }]
    mocks.seen = ['TARJETA DE PRUEBA', 'Débito Ejemplo']
    const user = userEvent.setup()
    setup()

    expect(screen.getByRole('button', { name: /Tarjeta de Prueba.*TDC de prueba/ })).toBeInTheDocument()
    // The mapped one is not offered again, whatever its case.
    expect(screen.queryByText('TARJETA DE PRUEBA')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Débito Ejemplo.*Llegó sin cuenta/ }))
    const sheet = screen.getByRole('dialog')
    expect(within(sheet).getByRole('textbox', { name: 'Tarjeta' })).toHaveValue('Débito Ejemplo')
    await user.selectOptions(within(sheet).getByRole('combobox', { name: 'Cuenta' }), 'acc-debit')
    await user.click(within(sheet).getByRole('button', { name: 'Guardar' }))
    expect(mocks.save).toHaveBeenCalledWith(
      { id: undefined, card_name: 'Débito Ejemplo', account_id: 'acc-debit' },
      expect.anything(),
    )
  })

  it('copies the endpoint', async () => {
    const user = userEvent.setup()
    setup()
    expect(screen.getByText('https://example.invalid/functions/v1/ingest-event')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Copiar dirección' }))
    expect(mocks.copy).toHaveBeenCalledWith('https://example.invalid/functions/v1/ingest-event')
    expect(screen.getByText(/Copiada/)).toBeInTheDocument()
  })
})
