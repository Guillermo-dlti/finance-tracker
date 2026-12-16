/// <reference lib="webworker" />
// Service worker. Same precache and offline navigation that generateSW used to
// produce, plus Web Push: show the notification and, on tap, open the route.

import { clientsClaim } from 'workbox-core'
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { notificationTarget, readPushPayload, type NavigateMessage } from './pwa/notificationTarget'

declare const self: ServiceWorkerGlobalScope

// registerType 'autoUpdate': a new version takes over right away.
self.skipWaiting()
clientsClaim()

precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html')))

self.addEventListener('push', (event) => {
  let data: unknown = null
  try {
    data = event.data?.json() ?? null
  } catch {
    data = null
  }
  const payload = readPushPayload(data)
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      icon: '/pwa-192x192.png',
      badge: '/pwa-64x64.png',
      data: { url: payload.url },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = notificationTarget((event.notification.data as { url?: unknown } | null)?.url)
  event.waitUntil(openRoute(url))
})

/** Focuses an open window and lets the app route there; otherwise opens one. */
async function openRoute(url: string): Promise<void> {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  const client = windows.find((w) => new URL(w.url).origin === self.location.origin)
  if (client) {
    const focused = await client.focus().catch(() => client)
    const message: NavigateMessage = { type: 'navigate', url }
    focused.postMessage(message)
    return
  }
  await self.clients.openWindow(url)
}
