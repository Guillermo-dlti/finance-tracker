import { describe, expect, it } from 'vitest'
import {
  budgetMessage,
  cardCutMessage,
  cardPaymentMessage,
  monthName,
  monthStartMessage,
  reviewMessage,
  testMessage,
  unrecognizedEmailMessage,
  weeklyMessage,
} from './messages.ts'

// Invented merchants, accounts and amounts.
const purchase = {
  transactionId: 'tx-1',
  type: 'expense' as const,
  amountCents: 18500,
  merchant: 'CAFETERIA',
  description: 'CAFETERIA',
}

describe('reviewMessage', () => {
  it('announces a purchase with amount and merchant', () => {
    expect(reviewMessage(purchase, false)).toEqual({
      title: 'Nueva compra',
      body: '$185.00 en CAFETERIA · Toca para revisar',
      url: '/por-revisar',
      tag: 'review-tx-1',
    })
  })

  it('hides the amount', () => {
    expect(reviewMessage(purchase, true).body).toBe('Compra en CAFETERIA · Toca para revisar')
  })

  it('announces an income', () => {
    const income = { ...purchase, type: 'income' as const, amountCents: 150000, merchant: 'EMPRESA FICTICIA' }
    expect(reviewMessage(income, false)).toMatchObject({
      title: 'Nuevo ingreso',
      body: '$1,500.00 de EMPRESA FICTICIA · Toca para revisar',
    })
    expect(reviewMessage(income, true).body).toBe('Ingreso de EMPRESA FICTICIA · Toca para revisar')
  })

  it('asks for the amount of a card payment', () => {
    const payment = { ...purchase, type: 'transfer' as const, amountCents: null, merchant: null }
    expect(reviewMessage(payment, false)).toMatchObject({
      title: 'Pago de tarjeta por revisar',
      body: 'Toca para confirmar el monto',
    })
  })

  it('falls back to the description without a merchant', () => {
    expect(reviewMessage({ ...purchase, merchant: null, description: 'TIENDA' }, false).body).toBe(
      '$185.00 en TIENDA · Toca para revisar',
    )
  })
})

describe('unrecognizedEmailMessage', () => {
  it('opens Correos de Gmail', () => {
    expect(unrecognizedEmailMessage('m-1')).toEqual({
      title: 'Correo no reconocido',
      body: 'Un correo de Santander no se pudo leer · Toca para verlo',
      url: '/mas/correos',
      tag: 'email-m-1',
    })
  })
})

describe('budgetMessage', () => {
  const state = { leftCents: 640000, perDayCents: 40000, overCents: 0 }

  it('warns at 80 %', () => {
    expect(budgetMessage('warning', '2026-12', state, false)).toEqual({
      title: 'Llevas el 80 % de lo que puedes gastar',
      body: 'Te quedan $6,400.00 · $400.00 por día',
      url: '/presupuesto',
      tag: 'budget-2026-12',
    })
    expect(budgetMessage('warning', '2026-12', state, true).body).toBe('Toca para ver lo que te queda')
  })

  it('says by how much the budget was passed', () => {
    const over = { leftCents: -250000, perDayCents: 0, overCents: 150000 }
    expect(budgetMessage('over', '2026-12', over, false)).toMatchObject({
      title: 'Te pasaste del presupuesto',
      body: 'Te pasaste por $1,500.00',
    })
    expect(budgetMessage('over', '2026-12', over, true).body).toBe('Toca para ver tu presupuesto')
  })

  it('explains when only the fixed still to pay go past it', () => {
    const pending = { leftCents: -80000, perDayCents: 0, overCents: 0 }
    expect(budgetMessage('over', '2026-12', pending, false).body).toBe(
      'Con los fijos por pagar te pasarías por $800.00',
    )
  })
})

describe('card messages', () => {
  it('reminds the cut with the current period', () => {
    expect(cardCutMessage('acc-1', 'Tarjeta', 1234500, false)).toEqual({
      title: 'Mañana corta tu tarjeta',
      body: 'Tarjeta · llevas $12,345.00 en este periodo',
      url: '/cuentas/acc-1',
      tag: 'card-acc-1',
    })
    expect(cardCutMessage('acc-1', 'Tarjeta', 1234500, true).body).toBe(
      'Tarjeta · toca para ver lo que llevas',
    )
  })

  it('reminds the payment with the statement balance', () => {
    expect(cardPaymentMessage('acc-1', 'Tarjeta', 980000, false)).toMatchObject({
      title: 'Hoy toca pagar tu tarjeta · $9,800.00',
      body: 'Tarjeta · saldo al corte',
    })
    expect(cardPaymentMessage('acc-1', 'Tarjeta', 980000, true)).toMatchObject({
      title: 'Hoy toca pagar tu tarjeta',
      body: 'Tarjeta · toca para ver el saldo al corte',
    })
  })
})

describe('weeklyMessage', () => {
  it('shows the week and what is left of the month', () => {
    expect(weeklyMessage(320000, { leftCents: 900000, perDayCents: 0, overCents: 0 }, false)).toEqual({
      title: 'Tu semana',
      body: 'Te costó $3,200.00 · te quedan $9,000.00 del mes',
      url: '/presupuesto',
      tag: 'weekly',
    })
  })

  it('says when the month is past the budget', () => {
    expect(weeklyMessage(320000, { leftCents: -50000, perDayCents: 0, overCents: 50000 }, false).body).toBe(
      'Te costó $3,200.00 · te pasaste por $500.00 este mes',
    )
    expect(weeklyMessage(320000, { leftCents: -50000, perDayCents: 0, overCents: 0 }, false).body).toBe(
      'Te costó $3,200.00 · con los fijos por pagar te pasarías por $500.00',
    )
  })

  it('works without a budget and hides amounts', () => {
    expect(weeklyMessage(320000, null, false).body).toBe('Te costó $3,200.00 esta semana')
    expect(weeklyMessage(320000, null, true).body).toBe('Toca para ver tu resumen de la semana')
  })
})

describe('monthStartMessage', () => {
  it('names the month in Spanish', () => {
    expect(monthName('2027-01')).toBe('enero')
    expect(monthName('2026-12')).toBe('diciembre')
    expect(monthStartMessage('2027-01', 3200000, false)).toEqual({
      title: 'Tu presupuesto de enero está listo',
      body: 'Puedes gastar $32,000.00',
      url: '/presupuesto',
      tag: 'month-2027-01',
    })
    expect(monthStartMessage('2027-01', 3200000, true).body).toBe('Toca para verlo')
  })
})

describe('testMessage', () => {
  it('opens the notifications screen', () => {
    expect(testMessage().url).toBe('/mas/notificaciones')
  })
})
