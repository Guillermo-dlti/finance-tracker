import { describe, expect, it } from 'vitest'
import { authErrorMessage } from './authErrors'

describe('authErrorMessage', () => {
  it('maps known Supabase error codes', () => {
    expect(authErrorMessage({ code: 'invalid_credentials' })).toBe(
      'Correo o contraseña incorrectos.',
    )
    expect(authErrorMessage({ code: 'user_already_exists' })).toMatch(/Ya existe/)
    expect(authErrorMessage({ code: 'signup_disabled' })).toMatch(/desactivado/)
  })

  it('detects network errors', () => {
    expect(authErrorMessage({ name: 'AuthRetryableFetchError' })).toMatch(
      /conexión/,
    )
    expect(authErrorMessage(new TypeError('Failed to fetch'))).toMatch(/conexión/)
  })

  it('falls back to a generic message', () => {
    expect(authErrorMessage({ code: 'something_new' })).toBe(
      'Algo salió mal. Vuelve a intentar.',
    )
    expect(authErrorMessage(undefined)).toBe('Algo salió mal. Vuelve a intentar.')
  })
})
