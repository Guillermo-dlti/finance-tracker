// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { cardKey, findWalletCard } from './walletCard'

// Invented data only.
const card = (card_name: string, account_id: string) => ({ card_name, account_id })

describe('cardKey', () => {
  it('ignores case, spaces, accents and symbols', () => {
    expect(cardKey('  Débito\u00a0  EJEMPLO® ')).toBe('debito ejemplo')
    expect(cardKey('De\u0301bito\u200b Ejemplo™')).toBe('debito ejemplo')
  })
})

describe('findWalletCard', () => {
  it('matches a name with or without its last digits', () => {
    const plain = [card('Tarjeta de Prueba', 'a')]
    for (const name of [
      'Tarjeta de Prueba •••• 1111',
      'TARJETA DE PRUEBA (··1111)',
      'Tarjeta de Prueba xx1111',
      'Tarjeta de Prueba - ...1111',
      'Tarjeta de Prueba terminación 1111',
    ]) {
      expect(findWalletCard(name, plain)?.account_id, name).toBe('a')
    }
    expect(findWalletCard('Tarjeta de Prueba', [card('Tarjeta de Prueba •1111', 'a')])?.account_id).toBe('a')
  })

  it('keeps cards with different digits apart', () => {
    const two = [card('Débito •••• 1111', 'a'), card('Débito •••• 2222', 'b')]
    expect(findWalletCard('débito •••• 2222', two)?.account_id).toBe('b')
    expect(findWalletCard('Débito •••• 3333', two)).toBeUndefined()
    expect(findWalletCard('Débito', two)).toBeUndefined()
  })

  it('does not strip numbers that are part of the name', () => {
    expect(findWalletCard('Plan 2030', [card('Plan', 'a')])).toBeUndefined()
  })
})
