// What a push notification carries and where tapping it leads. Shared by the
// service worker (src/sw.ts) and the app, so it has no DOM or worker types.

/** Payload sent by the `notify` function (supabase/functions/_shared/push.ts). */
export interface PushPayload {
  title: string
  body: string
  /** In-app route to open on tap, e.g. "/por-revisar". */
  url: string
  /** Notifications with the same tag replace each other. */
  tag?: string
}

/** Shown when a push arrives without a readable payload: iOS penalizes silent pushes. */
export const FALLBACK_PAYLOAD: PushPayload = {
  title: 'Stack',
  body: 'Tienes un aviso nuevo',
  url: '/',
}

/**
 * Only in-app routes are opened: a path starting with a single "/". Anything
 * else (absolute URLs, "//host", garbage) falls back to the home screen.
 */
export function notificationTarget(url: unknown): string {
  if (typeof url !== 'string') return '/'
  if (!url.startsWith('/') || url.startsWith('//') || url.includes('\\')) return '/'
  return url
}

/** Reads a push payload, filling what is missing; never throws. */
export function readPushPayload(data: unknown): PushPayload {
  if (typeof data !== 'object' || data === null) return FALLBACK_PAYLOAD
  const { title, body, url, tag } = data as Record<string, unknown>
  if (typeof title !== 'string' || title.trim() === '') return FALLBACK_PAYLOAD
  return {
    title,
    body: typeof body === 'string' ? body : '',
    url: notificationTarget(url),
    tag: typeof tag === 'string' && tag !== '' ? tag : undefined,
  }
}

/** Message the service worker posts to an open app window to change route. */
export interface NavigateMessage {
  type: 'navigate'
  url: string
}

export function isNavigateMessage(data: unknown): data is NavigateMessage {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as { type?: unknown }).type === 'navigate' &&
    typeof (data as { url?: unknown }).url === 'string'
  )
}
