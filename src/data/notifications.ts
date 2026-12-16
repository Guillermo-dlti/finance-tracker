import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { applicationServerKey, subscriptionRow } from '../pwa/pushSubscription'
import { pushSupport, readPushEnvironment, type PushSupport } from '../pwa/pushSupport'

export const notificationKeys = {
  all: ['notifications'] as const,
  preferences: ['notifications', 'preferences'] as const,
  device: ['notifications', 'device'] as const,
}

export interface NotificationPreferences {
  new_review: boolean
  unrecognized_email: boolean
  budget: boolean
  card: boolean
  weekly: boolean
  month_start: boolean
  hide_amounts: boolean
}

/** Same as the column defaults: everything on, amounts shown. */
export const DEFAULT_PREFERENCES: NotificationPreferences = {
  new_review: true,
  unrecognized_email: true,
  budget: true,
  card: true,
  weekly: true,
  month_start: true,
  hide_amounts: false,
}

const PREFERENCE_COLUMNS =
  'new_review, unrecognized_email, budget, card, weekly, month_start, hide_amounts'

/** The user's switches; the defaults until the first change creates the row. */
export function useNotificationPreferences() {
  return useQuery({
    queryKey: notificationKeys.preferences,
    queryFn: async (): Promise<NotificationPreferences> => {
      const { data, error } = await supabase
        .from('notification_preferences')
        .select(PREFERENCE_COLUMNS)
        .maybeSingle()
      if (error) throw error
      return data ?? DEFAULT_PREFERENCES
    },
  })
}

/** Saves one switch; the screen shows it at once and rolls back on error. */
export function useSavePreference() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (change: Partial<NotificationPreferences>) => {
      const current =
        queryClient.getQueryData<NotificationPreferences>(notificationKeys.preferences) ??
        DEFAULT_PREFERENCES
      // user_id defaults to auth.uid(): the first save creates the row.
      const { error } = await supabase
        .from('notification_preferences')
        .upsert({ ...current, ...change }, { onConflict: 'user_id' })
      if (error) throw error
    },
    onMutate: async (change) => {
      await queryClient.cancelQueries({ queryKey: notificationKeys.preferences })
      const previous = queryClient.getQueryData<NotificationPreferences>(notificationKeys.preferences)
      queryClient.setQueryData<NotificationPreferences>(notificationKeys.preferences, {
        ...(previous ?? DEFAULT_PREFERENCES),
        ...change,
      })
      return { previous }
    },
    onError: (_error, _change, context) => {
      if (context?.previous) {
        queryClient.setQueryData(notificationKeys.preferences, context.previous)
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationKeys.preferences }),
  })
}

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY ?? ''

/** Set when the user turns notifications off on this device, so opening the app does not resubscribe. */
const DISABLED_KEY = 'stack.push.disabled'

export interface DeviceState {
  support: PushSupport
  /** This device has a push subscription. */
  subscribed: boolean
  /** VITE_VAPID_PUBLIC_KEY is set in this build. */
  configured: boolean
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration()
  return (await registration?.pushManager.getSubscription()) ?? null
}

/** Waits for the service worker; it only exists in a production build. */
async function readyRegistration(): Promise<ServiceWorkerRegistration> {
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('service_worker_unavailable')), 10_000),
  )
  return Promise.race([navigator.serviceWorker.ready, timeout])
}

async function saveSubscription(subscription: PushSubscription): Promise<void> {
  const row = subscriptionRow(subscription.toJSON(), navigator.userAgent)
  if (!row) throw new Error('subscription_without_keys')
  const { error } = await supabase
    .from('push_subscriptions')
    .upsert({ ...row, last_seen_at: new Date().toISOString() }, { onConflict: 'user_id,endpoint' })
  if (error) throw error
}

async function subscribe(registration: ServiceWorkerRegistration): Promise<PushSubscription> {
  return registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: applicationServerKey(VAPID_PUBLIC_KEY),
  })
}

async function readDeviceState(): Promise<DeviceState> {
  const support = pushSupport(readPushEnvironment())
  const configured = VAPID_PUBLIC_KEY !== ''
  if (support !== 'granted') return { support, subscribed: false, configured }
  return { support, subscribed: (await currentSubscription()) !== null, configured }
}

/** This device's push state and the actions to turn notifications on and off. */
export function usePushDevice() {
  const queryClient = useQueryClient()
  const state = useQuery({ queryKey: notificationKeys.device, queryFn: readDeviceState })
  const refresh = () => queryClient.invalidateQueries({ queryKey: notificationKeys.device })

  const enable = useMutation({
    mutationFn: async (permission: Promise<NotificationPermission>) => {
      if ((await permission) !== 'granted') return
      const subscription = await subscribe(await readyRegistration())
      await saveSubscription(subscription)
      localStorage.removeItem(DISABLED_KEY)
    },
    onSettled: refresh,
  })

  const disable = useMutation({
    mutationFn: async () => {
      localStorage.setItem(DISABLED_KEY, '1')
      const subscription = await currentSubscription()
      if (!subscription) return
      const { error } = await supabase
        .from('push_subscriptions')
        .delete()
        .eq('endpoint', subscription.endpoint)
      if (error) throw error
      await subscription.unsubscribe()
    },
    onSettled: refresh,
  })

  return {
    state,
    /**
     * Call straight from the tap handler: iOS only shows the permission
     * prompt while handling a user gesture, so it is requested before any
     * await.
     */
    activate: () => enable.mutate(Notification.requestPermission()),
    activating: enable.isPending,
    activateError: enable.error,
    deactivate: () => disable.mutate(),
    deactivating: disable.isPending,
  }
}

/**
 * On app open: saves this device's subscription again (Safari may replace it
 * without telling), or recreates it if permission is granted but it is gone.
 * Never asks for permission and does nothing after "Desactivar".
 */
export async function syncPushSubscription(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  if (!VAPID_PUBLIC_KEY || localStorage.getItem(DISABLED_KEY)) return
  if (pushSupport(readPushEnvironment()) !== 'granted') return
  const registration = await navigator.serviceWorker.getRegistration()
  if (!registration) return
  const subscription = (await registration.pushManager.getSubscription()) ?? (await subscribe(registration))
  await saveSubscription(subscription)
}

export type TestResult = { status: string; delivered?: number }

/** "Enviar notificación de prueba": the notify function sends it to every device. */
export function useSendTestNotification() {
  return useMutation({
    mutationFn: async (): Promise<TestResult> => {
      const { data, error } = await supabase.functions.invoke<TestResult>('notify', {
        body: { action: 'test' },
      })
      if (error) throw error
      return data ?? { status: 'unknown' }
    },
  })
}
