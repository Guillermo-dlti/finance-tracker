import { describe, expect, it } from 'vitest'
import { sourcesText } from './sources'

describe('sourcesText', () => {
  it('names each source in the order they arrived', () => {
    expect(sourcesText({ source: 'gmail', sources: ['gmail'] })).toBe('Correo')
    expect(sourcesText({ source: 'wallet', sources: ['wallet', 'gmail'] })).toBe('Wallet · Correo')
    expect(sourcesText({ source: 'notification', sources: ['notification'] })).toBe('Notificación')
  })

  it('falls back to the origin, and says nothing for manual movements', () => {
    expect(sourcesText({ source: 'gmail', sources: [] })).toBe('Correo')
    expect(sourcesText({ source: 'manual', sources: [] })).toBeNull()
    expect(sourcesText({ source: 'manual', sources: ['wallet'] })).toBe('Wallet')
  })
})
