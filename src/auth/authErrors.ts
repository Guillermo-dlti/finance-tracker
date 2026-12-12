interface AuthErrorLike {
  code?: string
  name?: string
  message?: string
  status?: number
}

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'Correo o contraseña incorrectos.',
  user_already_exists: 'Ya existe una cuenta con ese correo. Inicia sesión.',
  email_exists: 'Ya existe una cuenta con ese correo. Inicia sesión.',
  weak_password: 'La contraseña es muy débil. Usa al menos 8 caracteres.',
  signup_disabled: 'El registro de cuentas nuevas está desactivado.',
  email_provider_disabled: 'El inicio de sesión con correo está desactivado.',
  email_address_invalid: 'El correo no es válido.',
  validation_failed: 'Revisa el correo y la contraseña.',
  email_not_confirmed: 'Falta confirmar el correo de esta cuenta.',
  over_request_rate_limit: 'Demasiados intentos. Espera un momento y vuelve a intentar.',
  over_email_send_rate_limit: 'Demasiados intentos. Espera un momento y vuelve a intentar.',
}

const NETWORK_ERROR = 'No hay conexión. Revisa tu internet y vuelve a intentar.'
const GENERIC_ERROR = 'Algo salió mal. Vuelve a intentar.'

/** Maps a Supabase auth error to a user-facing message in Spanish (MX). */
export function authErrorMessage(error: unknown): string {
  const e = (error ?? {}) as AuthErrorLike

  if (e.code && MESSAGES[e.code]) return MESSAGES[e.code]

  if (
    e.name === 'AuthRetryableFetchError' ||
    e.status === 0 ||
    /failed to fetch|network|load failed/i.test(e.message ?? '')
  ) {
    return NETWORK_ERROR
  }

  return GENERIC_ERROR
}
