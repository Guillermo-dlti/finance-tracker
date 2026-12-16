// Whether this device can receive push notifications, and why not.
//
// iOS only offers Web Push to a web app opened from the home screen
// (iOS 16.4+): in Safari itself there is no PushManager.

export type PushSupport =
  /** No Web Push here (e.g. iOS before 16.4 or an old browser). */
  | 'unsupported'
  /** iPhone or iPad in Safari: install the app on the home screen first. */
  | 'needs-install'
  /** The user blocked notifications for the app. */
  | 'denied'
  /** Supported; permission not asked yet. */
  | 'default'
  /** Permission granted. */
  | 'granted'

export interface PushEnvironment {
  isIOS: boolean
  /** Opened from the home screen icon. */
  standalone: boolean
  hasServiceWorker: boolean
  hasPushManager: boolean
  /** Notification.permission, or null when the Notification API is missing. */
  permission: NotificationPermission | null
}

export function pushSupport(env: PushEnvironment): PushSupport {
  if (env.isIOS && !env.standalone) return 'needs-install'
  if (!env.hasServiceWorker || !env.hasPushManager || env.permission === null) return 'unsupported'
  return env.permission
}

/** iPhone, iPod or iPad (iPadOS reports itself as a Mac with touch). */
export function isIOSDevice(userAgent: string, platform: string, maxTouchPoints: number): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1)
}

export function readPushEnvironment(): PushEnvironment {
  const nav = navigator as Navigator & { standalone?: boolean }
  const standalone =
    nav.standalone === true ||
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches)
  return {
    isIOS: isIOSDevice(nav.userAgent, nav.platform, nav.maxTouchPoints ?? 0),
    standalone,
    hasServiceWorker: 'serviceWorker' in nav,
    hasPushManager: 'PushManager' in window,
    permission: 'Notification' in window ? Notification.permission : null,
  }
}
