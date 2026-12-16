import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DeviceState, NotificationPreferences } from '../../data/notifications'
import { NotificationsScreen } from './NotificationsScreen'

const defaults: NotificationPreferences = {
  new_review: true,
  unrecognized_email: true,
  budget: true,
  card: true,
  weekly: true,
  month_start: true,
  hide_amounts: false,
}

const mocks = vi.hoisted(() => ({
  device: {} as Partial<DeviceState>,
  activate: vi.fn(),
  deactivate: vi.fn(),
  activateError: null as Error | null,
  prefs: null as NotificationPreferences | null,
  save: vi.fn(),
  sendTest: vi.fn(),
  testState: { isPending: false, data: undefined as unknown, error: null as Error | null },
}))

vi.mock('../../data/notifications', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../data/notifications')>()
  return {
    DEFAULT_PREFERENCES: original.DEFAULT_PREFERENCES,
    usePushDevice: () => ({
      state: {
        isPending: false,
        error: null,
        data: { support: 'default', subscribed: false, configured: true, ...mocks.device },
        refetch: vi.fn(),
      },
      activate: mocks.activate,
      activating: false,
      activateError: mocks.activateError,
      deactivate: mocks.deactivate,
      deactivating: false,
    }),
    useNotificationPreferences: () => ({ data: mocks.prefs ?? undefined, isPending: false }),
    useSavePreference: () => ({ mutate: mocks.save, isError: false }),
    useSendTestNotification: () => ({ mutate: mocks.sendTest, ...mocks.testState }),
  }
})

function setup() {
  render(
    <MemoryRouter>
      <NotificationsScreen />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  mocks.device = {}
  mocks.activateError = null
  mocks.prefs = { ...defaults }
  mocks.testState = { isPending: false, data: undefined, error: null }
  vi.clearAllMocks()
})

describe('NotificationsScreen before activating', () => {
  it('asks to install the app when opened in Safari on an iPhone', () => {
    mocks.device = { support: 'needs-install' }
    setup()
    expect(screen.getByRole('heading', { name: 'Agrega Stack a tu pantalla de inicio' })).toBeInTheDocument()
    expect(screen.getByText('Elige “Agregar a pantalla de inicio”.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Activar notificaciones' })).not.toBeInTheDocument()
  })

  it('explains when the device cannot receive notifications', () => {
    mocks.device = { support: 'unsupported' }
    setup()
    expect(screen.getByRole('heading', { name: 'No disponible' })).toBeInTheDocument()
  })

  it('explains how to unblock them', () => {
    mocks.device = { support: 'denied' }
    setup()
    expect(screen.getByText(/Actívalas en Ajustes → Notificaciones → Stack/)).toBeInTheDocument()
  })

  it('activates from the tap', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Activar notificaciones' }))
    expect(mocks.activate).toHaveBeenCalledTimes(1)
  })

  it('offers to activate again when permission is granted but this device has no subscription', () => {
    mocks.device = { support: 'granted', subscribed: false }
    setup()
    expect(screen.getByRole('button', { name: 'Activar notificaciones' })).toBeEnabled()
  })

  it('cannot activate without the public key in the build', () => {
    mocks.device = { configured: false }
    setup()
    expect(screen.getByRole('button', { name: 'Activar notificaciones' })).toBeDisabled()
    expect(screen.getByRole('alert')).toHaveTextContent('Falta configurar la clave pública')
  })

  it('says when activating failed', () => {
    mocks.activateError = new Error('service_worker_unavailable')
    setup()
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudieron activar')
  })
})

describe('NotificationsScreen once active', () => {
  beforeEach(() => {
    mocks.device = { support: 'granted', subscribed: true }
  })

  it('shows a switch per type with its state', () => {
    mocks.prefs = { ...defaults, weekly: false }
    setup()
    for (const name of [
      'Movimientos por revisar',
      'Correos no reconocidos',
      'Presupuesto',
      'Tarjeta de crédito',
      'Inicio de mes',
    ]) {
      expect(screen.getByRole('switch', { name })).toBeChecked()
    }
    expect(screen.getByRole('switch', { name: 'Resumen semanal' })).not.toBeChecked()
    expect(screen.getByRole('switch', { name: 'Ocultar montos en notificaciones' })).not.toBeChecked()
  })

  it('saves a switch', async () => {
    setup()
    await userEvent.click(screen.getByRole('switch', { name: 'Tarjeta de crédito' }))
    expect(mocks.save).toHaveBeenCalledWith({ card: false })
  })

  it('hides amounts', async () => {
    setup()
    await userEvent.click(screen.getByRole('switch', { name: 'Ocultar montos en notificaciones' }))
    expect(mocks.save).toHaveBeenCalledWith({ hide_amounts: true })
  })

  it('sends a test notification and says it was sent', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar notificación de prueba' }))
    expect(mocks.sendTest).toHaveBeenCalledTimes(1)
  })

  it('reports the test result', () => {
    mocks.testState = { isPending: false, data: { status: 'sent', delivered: 1 }, error: null }
    setup()
    expect(screen.getByText('Enviada. Debe llegar en unos segundos.')).toBeInTheDocument()
  })

  it('turns notifications off on this device', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Desactivar en este dispositivo' }))
    expect(mocks.deactivate).toHaveBeenCalledTimes(1)
  })
})
