import { describe, expect, it } from 'vitest'
import { dbErrorMessage } from './dbErrors'

describe('dbErrorMessage for people and debts', () => {
  it.each([
    ['23505', 'duplicate key value violates unique constraint "people_user_name_key"', 'Ya tienes una persona con ese nombre.'],
    ['23514', 'new row for relation "debts" violates check constraint "debts_shape"', 'Elige qué fue: un gasto tuyo o dinero que te prestaron.'],
    ['23514', 'people owe more (15000) than the expense (10000)', 'Lo que te deben pasa del monto del gasto.'],
    ['23514', 'the debt is paid more (50000) than its amount (30000)', 'Una deuda no puede quedar por debajo de lo ya pagado ni pagarse de más.'],
    ['23514', 'the movement does not match the kind of debt it pays', 'El movimiento no corresponde a la deuda que paga: revisa su tipo y su categoría.'],
    ['23503', 'this expense has payments from people linked to it', 'Este gasto tiene pagos de personas ligados. Quita primero esos pagos.'],
    ['23503', 'update or delete on table "debts" violates foreign key constraint "debt_payments_debt_fk"', 'Esta deuda tiene pagos. Quita primero esos pagos.'],
    ['23503', 'a system category cannot be deleted', 'Esta categoría es del sistema: no se puede borrar.'],
    ['P0002', 'movement not found or already reviewed', 'Este movimiento ya no está por revisar.'],
  ])('%s %s', (code, message, expected) => {
    expect(dbErrorMessage({ code, message })).toBe(expected)
  })

  it('leaves the other messages as they were', () => {
    expect(dbErrorMessage({ code: '23514', message: 'the split (2) is more than the refund (1)' })).toBe(
      'Repartiste más que el monto del reembolso.',
    )
    expect(dbErrorMessage({ code: '23503', message: 'whatever' })).toBe(
      'No se puede borrar porque tiene movimientos. Archívalo en su lugar.',
    )
  })
})
