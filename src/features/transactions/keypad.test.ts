import { describe, expect, it } from 'vitest'
import { groupThousands, keyFromKeyboard, pressKey, type PadKey } from './keypad'

/** Presses each key in turn; returns the final value and which keys were refused. */
function press(keys: PadKey[], from = '') {
  let value = from
  const refused: number[] = []
  keys.forEach((key, i) => {
    const r = pressKey(value, key)
    value = r.value
    if (!r.valid) refused.push(i)
  })
  return { value, refused }
}

const typed = (s: string) => [...s].map((c) => (c === '<' ? 'delete' : c)) as PadKey[]

describe('pressKey', () => {
  it('types pesos and cents', () => {
    expect(press(typed('1234.50'))).toEqual({ value: '1234.50', refused: [] })
  })

  it('starts "0." when the dot comes first', () => {
    expect(press(typed('.5')).value).toBe('0.5')
  })

  it('refuses a second dot and a third decimal', () => {
    expect(press(typed('1.2.3'))).toEqual({ value: '1.23', refused: [3] })
    expect(press(typed('1.234'))).toEqual({ value: '1.23', refused: [4] })
  })

  it('replaces the leading zero and refuses another one', () => {
    expect(press(typed('05'))).toEqual({ value: '5', refused: [] })
    expect(press(typed('00'))).toEqual({ value: '0', refused: [1] })
    expect(press(typed('0.05')).value).toBe('0.05')
  })

  it('stops at 9 digits of pesos, still taking cents', () => {
    expect(press(typed('1234567890'))).toEqual({ value: '123456789', refused: [9] })
    expect(press(typed('123456789.99')).value).toBe('123456789.99')
  })

  it('deletes one character, and refuses when empty', () => {
    expect(press(typed('12.5<<')).value).toBe('12')
    expect(press(typed('.<')).value).toBe('')
    expect(press(typed('<'))).toEqual({ value: '', refused: [0] })
  })

  it('keeps editing an existing amount', () => {
    expect(press(typed('<<1'), '25.50').value).toBe('25.1')
    expect(press(typed('9'), '25.50').refused).toEqual([0])
  })
})

describe('keyFromKeyboard', () => {
  it('maps digits, dot, comma and delete keys', () => {
    expect(['7', '.', ',', 'Backspace', 'Delete', 'a', 'Enter'].map(keyFromKeyboard)).toEqual([
      '7',
      '.',
      '.',
      'delete',
      'delete',
      null,
      null,
    ])
  })
})

describe('groupThousands', () => {
  it('adds commas to the pesos only', () => {
    expect(groupThousands('1234567.5')).toBe('1,234,567.5')
    expect(groupThousands('999')).toBe('999')
    expect(groupThousands('1000.')).toBe('1,000.')
    expect(groupThousands('')).toBe('')
  })
})
