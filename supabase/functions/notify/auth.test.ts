import { describe, expect, it, vi } from 'vitest'
import { bearerToken, isCronCall } from './auth.ts'

const TOKEN = 'x'.repeat(40)
const env = (values: Record<string, string>) => (name: string) => values[name]

describe('isCronCall', () => {
  it('accepts the configured token only', async () => {
    expect(await isCronCall(TOKEN, env({ NOTIFY_CRON_TOKEN: TOKEN }))).toBe(true)
    expect(await isCronCall('y'.repeat(40), env({ NOTIFY_CRON_TOKEN: TOKEN }))).toBe(false)
    expect(await isCronCall(null, env({ NOTIFY_CRON_TOKEN: TOKEN }))).toBe(false)
  })

  it('rejects everything when the secret is missing or short', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await isCronCall(TOKEN, env({}))).toBe(false)
    expect(await isCronCall('short', env({ NOTIFY_CRON_TOKEN: 'short' }))).toBe(false)
  })
})

describe('bearerToken', () => {
  it('reads Authorization: Bearer', () => {
    expect(bearerToken('Bearer abc.def')).toBe('abc.def')
    expect(bearerToken('bearer abc')).toBe('abc')
    expect(bearerToken('Basic abc')).toBeNull()
    expect(bearerToken(null)).toBeNull()
  })
})
