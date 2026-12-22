// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { bearerToken, hashToken } from './auth'

// Invented token, never a real one.
const TOKEN = `stk_${'ab'.repeat(32)}`

describe('bearerToken', () => {
  it('reads a well-formed token', () => {
    expect(bearerToken(`Bearer ${TOKEN}`)).toBe(TOKEN)
    expect(bearerToken(`bearer ${TOKEN} `)).toBe(TOKEN)
  })

  it('rejects anything else without looking it up', () => {
    expect(bearerToken(null)).toBeNull()
    expect(bearerToken('')).toBeNull()
    expect(bearerToken(TOKEN)).toBeNull()
    expect(bearerToken('Bearer ')).toBeNull()
    expect(bearerToken('Bearer stk_123')).toBeNull()
    expect(bearerToken(`Bearer ${TOKEN.toUpperCase()}`)).toBeNull()
    expect(bearerToken(`Basic ${TOKEN}`)).toBeNull()
  })
})

describe('hashToken', () => {
  it('is the lowercase hex sha256, like encode(digest(token, sha256), hex)', async () => {
    // sha256("abc"), a known test vector.
    expect(await hashToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
    expect(await hashToken(TOKEN)).toMatch(/^[0-9a-f]{64}$/)
  })
})
