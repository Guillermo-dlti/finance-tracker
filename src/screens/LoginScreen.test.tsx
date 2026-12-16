import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LoginScreen } from './LoginScreen'

const { signInWithPassword, signUp } = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
}))

vi.mock('../lib/supabase', () => ({
  supabase: { auth: { signInWithPassword, signUp } },
}))

// Fake test data only.
const EMAIL = 'test@example.com'
const PASSWORD = 'contrasena-de-prueba'

describe('LoginScreen', () => {
  beforeEach(() => {
    signInWithPassword.mockReset()
    signUp.mockReset()
  })

  it('shows the app name', () => {
    render(<LoginScreen />)
    expect(screen.getByText('Stack')).toBeInTheDocument()
  })

  it('signs in with email and password', async () => {
    signInWithPassword.mockResolvedValue({ data: {}, error: null })
    const user = userEvent.setup()
    render(<LoginScreen />)

    await user.type(screen.getByLabelText('Correo'), `  ${EMAIL} `)
    await user.type(screen.getByLabelText('Contraseña'), PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))

    expect(signInWithPassword).toHaveBeenCalledWith({
      email: EMAIL,
      password: PASSWORD,
    })
  })

  it('shows a Spanish message on invalid credentials', async () => {
    signInWithPassword.mockResolvedValue({
      data: {},
      error: { code: 'invalid_credentials', message: 'Invalid login credentials' },
    })
    const user = userEvent.setup()
    render(<LoginScreen />)

    await user.type(screen.getByLabelText('Correo'), EMAIL)
    await user.type(screen.getByLabelText('Contraseña'), PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Correo o contraseña incorrectos.',
    )
  })

  it('switches to sign-up and validates matching passwords', async () => {
    const user = userEvent.setup()
    render(<LoginScreen />)

    await user.click(screen.getByRole('button', { name: /Regístrate/ }))
    expect(screen.getByRole('heading', { name: 'Crear cuenta' })).toBeInTheDocument()

    await user.type(screen.getByLabelText('Correo'), EMAIL)
    await user.type(screen.getByLabelText('Contraseña'), PASSWORD)
    await user.type(screen.getByLabelText('Confirmar contraseña'), 'otra-distinta')
    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Las contraseñas no coinciden.')
    expect(signUp).not.toHaveBeenCalled()
  })

  it('rejects short passwords on sign-up', async () => {
    const user = userEvent.setup()
    render(<LoginScreen />)

    await user.click(screen.getByRole('button', { name: /Regístrate/ }))
    await user.type(screen.getByLabelText('Correo'), EMAIL)
    await user.type(screen.getByLabelText('Contraseña'), 'corta')
    await user.type(screen.getByLabelText('Confirmar contraseña'), 'corta')
    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(screen.getByRole('alert')).toHaveTextContent(/al menos 8 caracteres/)
    expect(signUp).not.toHaveBeenCalled()
  })

  it('signs up when the form is valid', async () => {
    signUp.mockResolvedValue({ data: { session: { access_token: 'x' } }, error: null })
    const user = userEvent.setup()
    render(<LoginScreen />)

    await user.click(screen.getByRole('button', { name: /Regístrate/ }))
    await user.type(screen.getByLabelText('Correo'), EMAIL)
    await user.type(screen.getByLabelText('Contraseña'), PASSWORD)
    await user.type(screen.getByLabelText('Confirmar contraseña'), PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(signUp).toHaveBeenCalledWith({ email: EMAIL, password: PASSWORD })
  })
})
