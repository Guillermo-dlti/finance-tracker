import { describe, expect, it } from 'vitest'
import { isIOSDevice, pushSupport, type PushEnvironment } from './pushSupport'

const env = (fields: Partial<PushEnvironment>): PushEnvironment => ({
  isIOS: true,
  standalone: true,
  hasServiceWorker: true,
  hasPushManager: true,
  permission: 'default',
  ...fields,
})

describe('pushSupport', () => {
  it('asks to install the app when an iPhone opens it in Safari', () => {
    expect(pushSupport(env({ standalone: false, hasPushManager: false, permission: null }))).toBe(
      'needs-install',
    )
  })

  it('reports an iOS without Web Push from the home screen as unsupported', () => {
    expect(pushSupport(env({ hasPushManager: false, permission: null }))).toBe('unsupported')
    expect(pushSupport(env({ isIOS: false, standalone: false, hasServiceWorker: false }))).toBe(
      'unsupported',
    )
  })

  it('follows the permission once supported', () => {
    expect(pushSupport(env({}))).toBe('default')
    expect(pushSupport(env({ permission: 'granted' }))).toBe('granted')
    expect(pushSupport(env({ permission: 'denied' }))).toBe('denied')
  })

  it('does not require installing outside iOS', () => {
    expect(pushSupport(env({ isIOS: false, standalone: false }))).toBe('default')
  })
})

describe('isIOSDevice', () => {
  it('recognizes iPhone and iPad, also iPadOS posing as a Mac', () => {
    expect(isIOSDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 'iPhone', 5)).toBe(true)
    expect(isIOSDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5)).toBe(true)
    expect(isIOSDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 0)).toBe(false)
  })
})
