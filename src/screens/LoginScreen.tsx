import { useState, type FormEvent } from 'react'
import { authErrorMessage } from '../auth/authErrors'
import { supabase } from '../lib/supabase'

type Mode = 'signIn' | 'signUp'

export const MIN_PASSWORD_LENGTH = 8

export function LoginScreen() {
  const [mode, setMode] = useState<Mode>('signIn')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const isSignUp = mode === 'signUp'

  function switchMode() {
    setMode(isSignUp ? 'signIn' : 'signUp')
    setError(null)
    setInfo(null)
    setConfirmPassword('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setInfo(null)

    const trimmedEmail = email.trim()

    if (isSignUp) {
      if (password.length < MIN_PASSWORD_LENGTH) {
        setError(`La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`)
        return
      }
      if (password !== confirmPassword) {
        setError('Las contraseñas no coinciden.')
        return
      }
    }

    setSubmitting(true)
    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
        })
        if (error) throw error
        // With "Confirm email" disabled, signUp returns a session and
        // AuthProvider switches screens. Otherwise, explain what to do.
        if (!data.session) {
          setInfo('Cuenta creada. Confirma tu correo y luego inicia sesión.')
          setMode('signIn')
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        })
        if (error) throw error
      }
    } catch (err) {
      setError(authErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="screen screen--center">
      <div className="brand">
        <img className="brand__icon" src="/icon.svg" alt="" width={64} height={64} />
        <p className="brand__name">Stack</p>
      </div>

      <header className="screen__header">
        <h1 className="screen__title">
          {isSignUp ? 'Crear cuenta' : 'Iniciar sesión'}
        </h1>
        <p className="screen__subtitle">
          {isSignUp
            ? 'Registra tu correo y una contraseña.'
            : 'Entra con tu correo y contraseña.'}
        </p>
      </header>

      <form className="form" onSubmit={handleSubmit} noValidate>
        <label className="field">
          <span className="field__label">Correo</span>
          <input
            className="field__input"
            type="email"
            name="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        <label className="field">
          <span className="field__label">Contraseña</span>
          <input
            className="field__input"
            type="password"
            name="password"
            autoComplete={isSignUp ? 'new-password' : 'current-password'}
            required
            minLength={isSignUp ? MIN_PASSWORD_LENGTH : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        {isSignUp && (
          <label className="field">
            <span className="field__label">Confirmar contraseña</span>
            <input
              className="field__input"
              type="password"
              name="confirmPassword"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </label>
        )}

        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
        {info && <p role="status">{info}</p>}

        <button
          className="button button--primary"
          type="submit"
          disabled={submitting || !email.trim() || !password}
        >
          {submitting
            ? 'Un momento…'
            : isSignUp
              ? 'Crear cuenta'
              : 'Iniciar sesión'}
        </button>
      </form>

      <button className="button button--link" type="button" onClick={switchMode}>
        {isSignUp ? '¿Ya tienes cuenta? Inicia sesión' : '¿No tienes cuenta? Regístrate'}
      </button>
    </main>
  )
}
