import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BalancePrivacyProvider } from '../privacy/BalancePrivacyProvider'
import { HIDE_BALANCES_KEY, PASSKEY_KEY } from '../privacy/balancePrivacy'
import type { PasskeyApi, VerifyResult } from '../privacy/webauthn'
import { PrivateAmount } from '../privacy/PrivateAmount'
import { AccountCard } from './AccountCard'
import { CardCarousel } from './CardCarousel'

// Made-up account and passkey.
const account = { type: 'debit' as const, name: 'Débito Demo', last_four: ['1111'] }

function api(verify = vi.fn(async (): Promise<VerifyResult> => ({ ok: true }))): PasskeyApi {
  return {
    available: () => true,
    register: vi.fn(async () => ({ ok: true as const, passkey: { id: 'AQID', userId: 'BAUG' } })),
    verify,
  }
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(PASSKEY_KEY, JSON.stringify({ id: 'AQID', userId: 'BAUG' }))
})

describe('AccountCard with "Ocultar saldos"', () => {
  it('shows the balance as usual outside the provider', () => {
    render(<AccountCard account={account} balance={123456} />)
    expect(screen.getByText('$1,234.56')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mostrar saldos' })).toBeNull()
  })

  it('covers the balance and reveals it with Face ID', async () => {
    const verify = vi.fn(async (): Promise<VerifyResult> => ({ ok: true }))
    render(
      <BalancePrivacyProvider passkeys={api(verify)}>
        <AccountCard account={account} balance={123456} />
      </BalancePrivacyProvider>,
    )
    expect(screen.queryByText('$1,234.56')).toBeNull()
    expect(screen.getByRole('button', { name: 'Saldo oculto' })).toHaveTextContent('$•••••')

    fireEvent.click(screen.getByRole('button', { name: 'Mostrar saldos' }))
    expect(verify).toHaveBeenCalledWith('AQID')
    await act(async () => {})
    expect(screen.getByText('$1,234.56')).toHaveClass('private-amount--unblur')

    fireEvent.click(screen.getByRole('button', { name: 'Ocultar saldos' }))
    expect(screen.queryByText('$1,234.56')).toBeNull()
    expect(verify).toHaveBeenCalledTimes(1)
  })

  it('reveals and hides other balances (the credit periods) together with the card', async () => {
    render(
      <BalancePrivacyProvider passkeys={api()}>
        <AccountCard account={account} balance={500} />
        <PrivateAmount amount="$42.00" />
      </BalancePrivacyProvider>,
    )
    expect(screen.queryByText('$42.00')).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Saldo oculto' })).toHaveLength(2)

    fireEvent.click(screen.getAllByRole('button', { name: 'Saldo oculto' })[1])
    await act(async () => {})
    expect(screen.getByText('$42.00')).toBeInTheDocument()
    expect(screen.getByText('$5.00')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Ocultar saldos' }))
    expect(screen.queryByText('$42.00')).toBeNull()
  })

  it('reveals from a tap on the covered balance too', async () => {
    const verify = vi.fn(async (): Promise<VerifyResult> => ({ ok: true }))
    render(
      <BalancePrivacyProvider passkeys={api(verify)}>
        <AccountCard account={account} balance={500} />
      </BalancePrivacyProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Saldo oculto' }))
    await act(async () => {})
    expect(screen.getByText('$5.00')).toBeInTheDocument()
  })

  it('shows the balance without an eye when the setting is off', () => {
    localStorage.setItem(HIDE_BALANCES_KEY, '0')
    render(
      <BalancePrivacyProvider passkeys={api()}>
        <AccountCard account={account} balance={500} />
      </BalancePrivacyProvider>,
    )
    expect(screen.getByText('$5.00')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mostrar saldos' })).toBeNull()
  })

  it('shows the balance, with no eye, when Face ID is not available', () => {
    render(
      <BalancePrivacyProvider passkeys={{ ...api(), available: () => false }}>
        <AccountCard account={account} balance={500} />
      </BalancePrivacyProvider>,
    )
    expect(screen.getByText('$5.00')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mostrar saldos' })).toBeNull()
  })

  it('offers only "Configurar Face ID" when the passkey fails, with no way to show without it', async () => {
    localStorage.setItem(PASSKEY_KEY, JSON.stringify({ id: 'Y3JlZC0x', userId: 'dXNlci0x' }))
    const verify = vi.fn(async (): Promise<VerifyResult> => ({ ok: false, reason: 'failed' }))
    render(
      <BalancePrivacyProvider passkeys={api(verify)}>
        <AccountCard account={account} balance={500} />
      </BalancePrivacyProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar saldos' }))
    await act(async () => {})
    expect(screen.getByRole('alert')).toHaveTextContent('Face ID no respondió')
    expect(screen.getByRole('button', { name: 'Configurar Face ID' })).toBeInTheDocument()
    expect(document.querySelector('.hold-button')).toBeNull()
    expect(screen.queryByText('$5.00')).toBeNull()
  })

  it('in the carousel, the eye asks for Face ID without opening the card', async () => {
    const verify = vi.fn(async (): Promise<VerifyResult> => ({ ok: true }))
    const onOpen = vi.fn()
    render(
      <BalancePrivacyProvider passkeys={api(verify)}>
        <CardCarousel
          cards={[
            {
              key: 'a',
              name: account.name,
              ariaLabel: `${account.name}. Ver detalle`,
              face: <AccountCard account={account} balance={500} />,
            },
          ]}
          activeIndex={0}
          onActiveChange={() => {}}
          onOpen={onOpen}
        />
      </BalancePrivacyProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar saldos' }))
    await act(async () => {})
    expect(verify).toHaveBeenCalled()
    expect(onOpen).not.toHaveBeenCalled()

    // The rest of the card still opens it.
    fireEvent.click(screen.getByText('Débito Demo'))
    expect(onOpen).toHaveBeenCalledWith(0)
  })
})
