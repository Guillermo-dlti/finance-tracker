import { describe, expect, it } from 'vitest'
import type { Person, PersonSender } from '../../lib/types'
import { senderMemory } from './senderMemory'

// Fake test data only.
const person = (id: string, name: string) => ({ id, name, archived: false }) as Person
const ana = person('ana', 'Persona Uno')
const beto = person('beto', 'Persona Dos')
const people = [ana, beto]
const remembered = (person_id: string): PersonSender[] => [
  { user_id: 'u', sender_key: 'remitente de prueba', person_id, created_at: '' },
]
const SENDER = '  Remitente de Prueba '

describe('senderMemory', () => {
  it('is on for a sender nobody has and with no other movements', () => {
    expect(senderMemory(SENDER, ana, [], people, 0)).toEqual({
      title: 'Recordar esta cuenta para Persona Uno',
      defaultOn: true,
      note: null,
    })
  })

  it('offers nothing without a sender, while the history loads, or if already hers', () => {
    expect(senderMemory(null, ana, [], people, 0)).toBeNull()
    expect(senderMemory('  ', ana, [], people, 0)).toBeNull()
    expect(senderMemory(SENDER, ana, [], people, undefined)).toBeNull()
    expect(senderMemory(SENDER, ana, remembered('ana'), people, 5)).toBeNull()
  })

  it('is off for a sender remembered for someone else, saying for whom', () => {
    expect(senderMemory(SENDER, ana, remembered('beto'), people, 0)).toEqual({
      title: 'Recordar esta cuenta para Persona Uno',
      defaultOn: false,
      note: 'Ya está recordada para Persona Dos. Si la enciendes, se recordará para Persona Uno en su lugar.',
    })
  })

  it('is off for a sender with movements that are not debt payments', () => {
    expect(senderMemory(SENDER, ana, [], people, 1)?.note).toBe(
      'Esta cuenta ya tiene 1 movimiento que no es pago de deudas.',
    )
    expect(senderMemory(SENDER, ana, [], people, 4)).toMatchObject({
      defaultOn: false,
      note: 'Esta cuenta ya tiene 4 movimientos que no son pagos de deudas.',
    })
  })
})
