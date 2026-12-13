// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { authenticate, type Env } from './auth'

// Invented values, only for the tests.
const TOKEN = 'a'.repeat(64)
const USER_ID = '00000000-0000-4000-8000-000000000000'

const env =
  (values: Record<string, string>): Env =>
  (name) =>
    values[name]

describe('authenticate', () => {
  const configured = env({ IMPORT_TOKEN: TOKEN, IMPORT_USER_ID: USER_ID })

  it('returns the user for the right token', async () => {
    expect(await authenticate(TOKEN, configured)).toBe(USER_ID)
  })

  it('rejects a wrong or missing token', async () => {
    expect(await authenticate('b'.repeat(64), configured)).toBeNull()
    expect(await authenticate(TOKEN.slice(1), configured)).toBeNull()
    expect(await authenticate('', configured)).toBeNull()
    expect(await authenticate(null, configured)).toBeNull()
  })

  it('rejects everything when the secrets are missing or weak', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await authenticate(TOKEN, env({}))).toBeNull()
    expect(await authenticate('short', env({ IMPORT_TOKEN: 'short', IMPORT_USER_ID: USER_ID }))).toBeNull()
    expect(await authenticate(TOKEN, env({ IMPORT_TOKEN: TOKEN, IMPORT_USER_ID: 'me' }))).toBeNull()
  })
})
