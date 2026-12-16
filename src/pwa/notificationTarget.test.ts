import { describe, expect, it } from 'vitest'
import {
  FALLBACK_PAYLOAD,
  isNavigateMessage,
  notificationTarget,
  readPushPayload,
} from './notificationTarget'

describe('notificationTarget', () => {
  it('keeps in-app routes', () => {
    expect(notificationTarget('/por-revisar')).toBe('/por-revisar')
    expect(notificationTarget('/cuentas/abc?x=1')).toBe('/cuentas/abc?x=1')
  })

  it('sends anything else home', () => {
    expect(notificationTarget('https://example.com')).toBe('/')
    expect(notificationTarget('//example.com/x')).toBe('/')
    expect(notificationTarget('/\\example.com')).toBe('/')
    expect(notificationTarget('presupuesto')).toBe('/')
    expect(notificationTarget(undefined)).toBe('/')
    expect(notificationTarget(42)).toBe('/')
  })
})

describe('readPushPayload', () => {
  it('reads a full payload', () => {
    expect(
      readPushPayload({ title: 'Nueva compra', body: 'Toca para revisar', url: '/por-revisar', tag: 't1' }),
    ).toEqual({ title: 'Nueva compra', body: 'Toca para revisar', url: '/por-revisar', tag: 't1' })
  })

  it('fills a missing body, url and tag', () => {
    expect(readPushPayload({ title: 'Hola' })).toEqual({
      title: 'Hola',
      body: '',
      url: '/',
      tag: undefined,
    })
  })

  it('falls back when there is no usable title', () => {
    expect(readPushPayload(null)).toBe(FALLBACK_PAYLOAD)
    expect(readPushPayload('texto')).toBe(FALLBACK_PAYLOAD)
    expect(readPushPayload({ title: '  ' })).toBe(FALLBACK_PAYLOAD)
  })

  it('never opens an external url', () => {
    expect(readPushPayload({ title: 'x', url: 'https://example.com' }).url).toBe('/')
  })
})

describe('isNavigateMessage', () => {
  it('recognizes navigate messages only', () => {
    expect(isNavigateMessage({ type: 'navigate', url: '/' })).toBe(true)
    expect(isNavigateMessage({ type: 'navigate' })).toBe(false)
    expect(isNavigateMessage({ type: 'other', url: '/' })).toBe(false)
    expect(isNavigateMessage(null)).toBe(false)
  })
})
