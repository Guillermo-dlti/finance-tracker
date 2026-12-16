import { describe, expect, it } from 'vitest'
import { applicationServerKey, deviceLabel, subscriptionRow } from './pushSubscription'

describe('applicationServerKey', () => {
  it('decodes base64url without padding', () => {
    expect([...applicationServerKey('BP8-_w')]).toEqual([4, 255, 62, 255])
  })
})

describe('deviceLabel', () => {
  it('names the device', () => {
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('iPhone')
    expect(deviceLabel('Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)')).toBe('iPad')
    expect(deviceLabel('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('Mac')
    expect(deviceLabel('Mozilla/5.0 (Linux; Android 14)')).toBe('Android')
    expect(deviceLabel('Mozilla/5.0 (X11; Linux x86_64)')).toBe('Computadora')
  })
})

describe('subscriptionRow', () => {
  it('takes the endpoint and keys', () => {
    expect(
      subscriptionRow(
        { endpoint: 'https://push.example.invalid/1', keys: { p256dh: 'pk', auth: 'ak' } },
        'Mozilla/5.0 (iPhone)',
      ),
    ).toEqual({ endpoint: 'https://push.example.invalid/1', p256dh: 'pk', auth: 'ak', device: 'iPhone' })
  })

  it('rejects a subscription without keys', () => {
    expect(subscriptionRow({ endpoint: 'https://push.example.invalid/1' }, '')).toBeNull()
    expect(subscriptionRow({ keys: { p256dh: 'pk', auth: 'ak' } }, '')).toBeNull()
  })
})
