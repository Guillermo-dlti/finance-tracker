import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ImportError } from '../../data/review'
import { ImportErrorItem } from './ImportErrorItem'

// Fake test data only.
const item = (body: string | null): ImportError => ({
  id: 'e1',
  message_id: 'test-1',
  received_at: '2027-01-06T15:30:00Z',
  subject: 'Has recibido un depósito a tu cuenta',
  status: 'unrecognized',
  error: 'El lector de Santander no reconoció el formato',
  body,
  created_at: '2027-01-06T15:30:00Z',
})

const html =
  '<head><title>Aviso</title></head><table><tr><td><p>Abono por <strong>$1.00 MXN</strong> a la terminaci&oacute;n 3333</p></td></tr></table>'

describe('ImportErrorItem', () => {
  it('shows an HTML body as converted text and can switch to the original', async () => {
    const user = userEvent.setup()
    const { container } = render(<ImportErrorItem item={item(html)} onResolve={vi.fn()} />)
    const pre = () => container.querySelector('pre')!

    expect(pre().textContent).toBe('Abono por $1.00 MXN a la terminación 3333')

    await user.click(screen.getByRole('button', { name: 'Ver HTML original' }))
    expect(pre().textContent).toBe(html)
    expect(screen.getByRole('button', { name: 'Copiar HTML' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Ver texto convertido' }))
    expect(pre().textContent).toBe('Abono por $1.00 MXN a la terminación 3333')
  })

  it('shows a plain-text body as it is, without the HTML button', () => {
    const body = 'Estimado Cliente:\n\nmonto < $100'
    const { container } = render(<ImportErrorItem item={item(body)} onResolve={vi.fn()} />)
    expect(container.querySelector('pre')!.textContent).toBe(body)
    expect(screen.queryByRole('button', { name: 'Ver HTML original' })).not.toBeInTheDocument()
  })
})
