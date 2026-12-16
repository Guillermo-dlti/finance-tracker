import { describe, expect, it, vi } from 'vitest'
import { testMessage } from './notifications/messages.ts'
import {
  DEFAULT_PREFERENCES,
  sendToUser,
  type Claim,
  type Preferences,
  type PushSender,
  type PushStore,
  type Subscription,
} from './push.ts'

function fakeStore(options: { prefs?: Partial<Preferences>; subs?: Subscription[] } = {}) {
  const claimed = new Set<string>()
  const deleted: string[] = []
  const store: PushStore = {
    preferences: async () => ({ ...DEFAULT_PREFERENCES, ...options.prefs }),
    subscriptions: async () =>
      options.subs ?? [{ id: 's1', endpoint: 'https://push.example.invalid/1', p256dh: 'k', auth: 'a' }],
    deleteSubscription: async (id) => {
      deleted.push(id)
    },
    claim: async (userId: string, claim: Claim) => {
      const key = `${userId}|${claim.kind}|${claim.periodKey}`
      if (claimed.has(key)) return false
      claimed.add(key)
      return true
    },
  }
  return { store, claimed, deleted }
}

const okSender = (status = 201): PushSender & { sent: string[] } => {
  const sent: string[] = []
  return {
    sent,
    send: async (_target, payload) => {
      sent.push(payload)
      return status
    },
  }
}

const message = { title: 'Tu semana', body: 'Te costó $1.00', url: '/presupuesto', tag: 'weekly' }

describe('sendToUser', () => {
  it('sends the message as JSON to every device', async () => {
    const { store } = fakeStore({
      subs: [
        { id: 's1', endpoint: 'https://push.example.invalid/1', p256dh: 'k', auth: 'a' },
        { id: 's2', endpoint: 'https://push.example.invalid/2', p256dh: 'k', auth: 'a' },
      ],
    })
    const sender = okSender()
    const result = await sendToUser(store, sender, { userId: 'u1', kind: 'weekly', build: () => message })
    expect(result).toEqual({ status: 'sent', delivered: 2, removed: 0, failed: 0 })
    expect(JSON.parse(sender.sent[0])).toEqual(message)
  })

  it('respects the switch of each type', async () => {
    const { store } = fakeStore({ prefs: { weekly: false } })
    const sender = okSender()
    expect(await sendToUser(store, sender, { userId: 'u1', kind: 'weekly', build: () => message })).toEqual({
      status: 'disabled',
    })
    expect(sender.sent).toEqual([])
  })

  it('always sends the test notification', async () => {
    const { store } = fakeStore({ prefs: { new_review: false, weekly: false } })
    const result = await sendToUser(store, okSender(), { userId: 'u1', kind: 'test', build: testMessage })
    expect(result.status).toBe('sent')
  })

  it('passes hide_amounts to the text', async () => {
    const { store } = fakeStore({ prefs: { hide_amounts: true } })
    const build = vi.fn(() => message)
    await sendToUser(store, okSender(), { userId: 'u1', kind: 'weekly', build })
    expect(build).toHaveBeenCalledWith(true)
  })

  it('claims nothing when the user has no devices', async () => {
    const { store, claimed } = fakeStore({ subs: [] })
    const result = await sendToUser(store, okSender(), {
      userId: 'u1',
      kind: 'budget',
      build: () => message,
      claims: [{ kind: 'budget_80', periodKey: '2026-12' }],
    })
    expect(result).toEqual({ status: 'no_devices' })
    expect(claimed.size).toBe(0)
  })

  it('sends a claimed notification only once', async () => {
    const { store } = fakeStore()
    const sender = okSender()
    const request = {
      userId: 'u1',
      kind: 'budget' as const,
      build: () => message,
      claims: [{ kind: 'budget_80' as const, periodKey: '2026-12' }],
    }
    expect((await sendToUser(store, sender, request)).status).toBe('sent')
    expect(await sendToUser(store, sender, request)).toEqual({ status: 'already_sent' })
    expect(sender.sent).toHaveLength(1)
  })

  it('claims the extra keys along with the first', async () => {
    const { store, claimed } = fakeStore()
    await sendToUser(store, okSender(), {
      userId: 'u1',
      kind: 'budget',
      build: () => message,
      claims: [
        { kind: 'budget_100', periodKey: '2026-12' },
        { kind: 'budget_80', periodKey: '2026-12' },
      ],
    })
    expect([...claimed].sort()).toEqual(['u1|budget_100|2026-12', 'u1|budget_80|2026-12'])
  })

  it('removes subscriptions the push service says are gone', async () => {
    const { store, deleted } = fakeStore()
    const result = await sendToUser(store, okSender(410), { userId: 'u1', kind: 'weekly', build: () => message })
    expect(result).toEqual({ status: 'sent', delivered: 0, removed: 1, failed: 0 })
    expect(deleted).toEqual(['s1'])
  })

  it('counts other errors without removing the device', async () => {
    const { store, deleted } = fakeStore()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const throwing: PushSender = {
      send: async () => {
        throw new Error('network')
      },
    }
    expect(await sendToUser(store, throwing, { userId: 'u1', kind: 'weekly', build: () => message })).toEqual({
      status: 'sent',
      delivered: 0,
      removed: 0,
      failed: 1,
    })
    expect(await sendToUser(store, okSender(500), { userId: 'u1', kind: 'weekly', build: () => message })).toMatchObject({
      failed: 1,
    })
    expect(deleted).toEqual([])
  })

  it('skips when there is nothing to say', async () => {
    const { store, claimed } = fakeStore()
    const result = await sendToUser(store, okSender(), {
      userId: 'u1',
      kind: 'card',
      build: () => null,
      claims: [{ kind: 'card_payment', periodKey: 'a:2026-12-04' }],
    })
    expect(result).toEqual({ status: 'nothing_to_send' })
    expect(claimed.size).toBe(0)
  })
})
