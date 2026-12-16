import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const upsert = vi.fn(async () => ({ error: null }))
const eqDelete = vi.fn(async () => ({ error: null }))

vi.mock('../lib/supabase', () => ({
  supabase: {
    from: () => ({ upsert, delete: () => ({ eq: eqDelete }) }),
    functions: { invoke: vi.fn() },
  },
}))

// Invented subscription.
const subscriptionJSON = {
  endpoint: 'https://push.example.invalid/device-1',
  keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
}

function fakeSubscription() {
  return { endpoint: subscriptionJSON.endpoint, toJSON: () => subscriptionJSON, unsubscribe: vi.fn() }
}

function installBrowser(options: { permission: NotificationPermission; existing: boolean }) {
  const existing = options.existing ? fakeSubscription() : null
  const pushManager = {
    getSubscription: vi.fn(async () => existing),
    subscribe: vi.fn(async () => fakeSubscription()),
  }
  const registration = { pushManager }
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { getRegistration: vi.fn(async () => registration), ready: Promise.resolve(registration) },
  })
  vi.stubGlobal('PushManager', function PushManager() {})
  const requestPermission = vi.fn(async () => 'granted' as NotificationPermission)
  vi.stubGlobal('Notification', { permission: options.permission, requestPermission })
  return { pushManager, requestPermission }
}

async function load() {
  vi.resetModules()
  vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'BP8-_w')
  return import('./notifications')
}

beforeEach(() => {
  localStorage.clear()
  upsert.mockClear()
  eqDelete.mockClear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  // jsdom has no service worker: remove the fake.
  delete (navigator as unknown as Record<string, unknown>).serviceWorker
})

describe('syncPushSubscription', () => {
  it('saves the existing subscription again', async () => {
    const { pushManager } = installBrowser({ permission: 'granted', existing: true })
    const { syncPushSubscription } = await load()
    await syncPushSubscription()
    expect(pushManager.subscribe).not.toHaveBeenCalled()
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: subscriptionJSON.endpoint,
        p256dh: 'p256dh-key',
        auth: 'auth-key',
      }),
      { onConflict: 'user_id,endpoint' },
    )
  })

  it('recreates a lost subscription when permission is granted', async () => {
    const { pushManager } = installBrowser({ permission: 'granted', existing: false })
    const { syncPushSubscription } = await load()
    await syncPushSubscription()
    expect(pushManager.subscribe).toHaveBeenCalledWith(
      expect.objectContaining({ userVisibleOnly: true }),
    )
    expect(upsert).toHaveBeenCalled()
  })

  it('never asks for permission and respects "Desactivar"', async () => {
    const { requestPermission } = installBrowser({ permission: 'default', existing: false })
    const { syncPushSubscription } = await load()
    await syncPushSubscription()
    expect(requestPermission).not.toHaveBeenCalled()
    expect(upsert).not.toHaveBeenCalled()

    installBrowser({ permission: 'granted', existing: false })
    localStorage.setItem('stack.push.disabled', '1')
    await syncPushSubscription()
    expect(upsert).not.toHaveBeenCalled()
  })
})

describe('usePushDevice', () => {
  function wrapper({ children }: { children: ReactNode }) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }

  it('asks for permission synchronously on activate, then subscribes and saves', async () => {
    const { requestPermission, pushManager } = installBrowser({ permission: 'default', existing: false })
    localStorage.setItem('stack.push.disabled', '1')
    const { usePushDevice } = await load()
    const { result } = renderHook(() => usePushDevice(), { wrapper })
    await waitFor(() => expect(result.current.state.data?.support).toBe('default'))

    act(() => result.current.activate())
    // Still inside the tap: no await happened before asking.
    expect(requestPermission).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(upsert).toHaveBeenCalled())
    expect(pushManager.subscribe).toHaveBeenCalled()
    expect(localStorage.getItem('stack.push.disabled')).toBeNull()
  })

  it('deactivates: deletes the row, unsubscribes and remembers it', async () => {
    installBrowser({ permission: 'granted', existing: true })
    const { usePushDevice } = await load()
    const { result } = renderHook(() => usePushDevice(), { wrapper })
    await waitFor(() => expect(result.current.state.data?.subscribed).toBe(true))
    act(() => result.current.deactivate())
    await waitFor(() => expect(eqDelete).toHaveBeenCalledWith('endpoint', subscriptionJSON.endpoint))
    expect(localStorage.getItem('stack.push.disabled')).toBe('1')
  })
})
