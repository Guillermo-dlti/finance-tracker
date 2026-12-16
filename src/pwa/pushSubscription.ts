// Turning a browser PushSubscription into a push_subscriptions row.

/** The VAPID public key (base64url) as the bytes pushManager.subscribe wants. */
export function applicationServerKey(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/** Short device name shown nowhere sensitive: "iPhone", "iPad", "Mac"… */
export function deviceLabel(userAgent: string): string {
  if (/iPhone/.test(userAgent)) return 'iPhone'
  if (/iPad/.test(userAgent)) return 'iPad'
  if (/Android/.test(userAgent)) return 'Android'
  if (/Macintosh/.test(userAgent)) return 'Mac'
  return 'Computadora'
}

export interface SubscriptionRow {
  endpoint: string
  p256dh: string
  auth: string
  device: string
}

/** The row to save from PushSubscription.toJSON(); null if it lacks its keys. */
export function subscriptionRow(json: PushSubscriptionJSON, userAgent: string): SubscriptionRow | null {
  const p256dh = json.keys?.p256dh
  const auth = json.keys?.auth
  if (!json.endpoint || !p256dh || !auth) return null
  return { endpoint: json.endpoint, p256dh, auth, device: deviceLabel(userAgent) }
}
