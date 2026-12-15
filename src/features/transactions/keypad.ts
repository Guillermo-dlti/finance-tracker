/** A key of the quick entry number pad. */
export type PadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'delete'

export const MAX_INTEGER_DIGITS = 9
export const MAX_DECIMALS = 2

/**
 * The amount after pressing a key. The amount is plain text with digits and
 * at most one dot ("1234.5"); thousands commas are only for display. A key
 * that cannot apply (a third decimal, a second dot, deleting nothing, a
 * tenth digit, another leading zero) leaves it as is and is `valid: false`,
 * so the amount can shake.
 */
export function pressKey(value: string, key: PadKey): { value: string; valid: boolean } {
  const keep = { value, valid: false }
  if (key === 'delete') {
    if (value === '') return keep
    const next = value.slice(0, -1)
    // "0." → "" rather than a lonely "0" the user never typed.
    return { value: next === '0' && value === '0.' ? '' : next, valid: true }
  }

  const dot = value.indexOf('.')
  if (key === '.') {
    if (dot !== -1) return keep
    return { value: value === '' ? '0.' : `${value}.`, valid: true }
  }

  if (dot !== -1) {
    if (value.length - dot - 1 >= MAX_DECIMALS) return keep
    return { value: value + key, valid: true }
  }
  if (value === '0') {
    // A leading zero is replaced, never repeated.
    return key === '0' ? keep : { value: key, valid: true }
  }
  if (value.length >= MAX_INTEGER_DIGITS) return keep
  return { value: value + key, valid: true }
}

/** The key a physical keyboard key stands for, if any ("," types the dot). */
export function keyFromKeyboard(key: string): PadKey | null {
  if (/^[0-9]$/.test(key)) return key as PadKey
  if (key === '.' || key === ',') return '.'
  if (key === 'Backspace' || key === 'Delete') return 'delete'
  return null
}

/** "1234567.5" → "1,234,567.5": thousands commas for display only. */
export function groupThousands(value: string): string {
  const [int, dec] = value.split('.')
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return dec === undefined ? grouped : `${grouped}.${dec}`
}
