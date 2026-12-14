// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { toPlainText } from './htmlToText'
import { isNotMovement } from './notMovement'
import { readEml } from './parsers/readEml'

const FIXTURES = join(import.meta.dirname, 'parsers', 'fixtures', 'santander')
const NOTICES = ['promo.txt', 'statement.txt']

/** Subject and plain text of a fixture, as the function receives them. */
function load(name: string): { subject: string; text: string } {
  if (name.endsWith('.eml')) {
    const eml = readEml(readFileSync(join(FIXTURES, name), 'latin1'))
    return { subject: eml.subject, text: toPlainText(eml.plainBody) }
  }
  const raw = readFileSync(join(FIXTURES, name), 'utf8')
  const match = /^Subject:(.*)\r?\n\r?\n([\s\S]*)$/.exec(raw)
  if (!match) throw new Error(`Fixture ${name} has no Subject line`)
  return { subject: match[1].trim(), text: toPlainText(match[2]) }
}

describe('isNotMovement', () => {
  for (const file of NOTICES) {
    it(`ignores the notice ${file}`, () => {
      const { subject, text } = load(file)
      expect(isNotMovement(subject, text)).toBe(true)
    })
  }

  const movements = readdirSync(FIXTURES).filter((f) => !NOTICES.includes(f))
  for (const file of movements) {
    it(`never ignores the transaction ${file}`, () => {
      const { subject, text } = load(file)
      expect(isNotMovement(subject, text)).toBe(false)
    })
  }

  it('keeps an unknown email with an account ending as not recognized', () => {
    const text =
      'Retiro en cajero con tu tarjeta de débito terminación **2222 por $500.00 MXN el 04/01/2027.'
    expect(isNotMovement('Retiro de efectivo', text)).toBe(false)
  })

  it('keeps a masked number without the word terminación', () => {
    expect(isNotMovement('Aviso', 'Movimiento en tu cuenta ****2222 por $10.00')).toBe(false)
  })

  it('ignores a known notice subject even if it names a card', () => {
    const text = 'Tu estado de cuenta de la tarjeta terminación 1111 ya está disponible.'
    expect(isNotMovement('Tu estado de cuenta está disponible', text)).toBe(true)
  })

  it('ignores a notice without any account ending', () => {
    expect(isNotMovement('Actualiza tus datos', 'Estimado Cliente: actualiza tus datos.')).toBe(true)
  })
})
