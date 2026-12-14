// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { toPlainText } from '../htmlToText'
import { amountToCents, findDate, parseSantander, type ParsedEmail } from './santander'
import { readEml } from './readEml'

const FIXTURES = join(import.meta.dirname, 'fixtures', 'santander')

/** Fixture files: "Subject: …" line, blank line, then the body. */
function loadFixture(name: string): { subject: string; body: string } {
  const raw = readFileSync(join(FIXTURES, name), 'utf8')
  const match = /^Subject:(.*)\r?\n\r?\n([\s\S]*)$/.exec(raw)
  if (!match) throw new Error(`Fixture ${name} has no Subject line`)
  return { subject: match[1].trim(), body: match[2] }
}

// Ways the plain-text body can differ from what the email shows.
const mutators: Record<string, (text: string) => string> = {
  original: (t) => t,
  'one line': (t) => t.replace(/\r?\n/g, ' '),
  'double line breaks': (t) => t.replace(/\n/g, '\n\n'),
  'double spaces': (t) => t.replace(/ /g, '  '),
  crlf: (t) => t.replace(/\n/g, '\r\n'),
  indented: (t) => t.replace(/^/gm, '    '),
  'non-breaking spaces': (t) => t.replace(/ /g, '\u00a0'),
  'line break inside sentences': (t) =>
    t.replace(/ (por un monto|con tu tarjeta|a tu cuenta|a la cuenta) /g, '\n$1\n'),
  tabs: (t) => t.replace(/: /g, ':\t'),
}

const expected: Record<string, ParsedEmail> = {
  'credit-purchase.txt': {
    kind: 'credit_purchase',
    lastFour: '1111',
    amountCents: 123450,
    date: '2027-01-03',
    merchant: 'CAFETERIA EJEMPLO SA',
  },
  'credit-purchase-variant.txt': {
    kind: 'credit_purchase',
    lastFour: '1111',
    amountCents: 1234506,
    date: '2027-02-28',
    merchant: 'FARMACIA FICTICIA 123',
  },
  'debit-purchase.txt': {
    kind: 'debit_purchase',
    lastFour: '2222',
    amountCents: 8500,
    date: '2027-01-04',
    merchant: 'TIENDA DE PRUEBA MX',
  },
  'spei-in.txt': {
    kind: 'spei_in',
    lastFour: '3333',
    amountCents: 50000,
    date: '2027-01-02',
    bank: 'BANCO EJEMPLO',
    concept: 'Pago de prueba',
    senderLastFour: '4444',
  },
  'transfer-out.txt': {
    kind: 'transfer_out',
    fromLastFour: '3333',
    toLastFour: '5555',
    toBank: 'BANCO EJEMPLO',
    amountCents: 15000,
    date: '2027-01-05',
  },
  'card-payment.txt': {
    kind: 'card_payment',
    cardLastFour: '1111',
    date: '2027-01-05',
  },
}

describe('parseSantander', () => {
  for (const [file, result] of Object.entries(expected)) {
    describe(file, () => {
      const { subject, body } = loadFixture(file)
      for (const [name, mutate] of Object.entries(mutators)) {
        it(`reads it (${name})`, () => {
          expect(parseSantander(subject, mutate(body))).toEqual(result)
        })
      }
    })
  }

  describe('spei-in.html (HTML-only email, converted before the parser)', () => {
    const { subject, body } = loadFixture('spei-in.html')
    const result: ParsedEmail = {
      kind: 'spei_in',
      lastFour: '3333',
      amountCents: 275000,
      date: '2027-01-06',
      bank: 'BANCO EJEMPLO',
      concept: 'Pago de prueba HTML',
      senderLastFour: '4444',
    }
    const htmlMutators: Record<string, (text: string) => string> = {
      original: (t) => t,
      'one line': (t) => t.replace(/\r?\n/g, ' '),
      crlf: (t) => t.replace(/\n/g, '\r\n'),
      indented: (t) => t.replace(/^/gm, '    '),
      'double spaces': (t) => t.replace(/ /g, '  '),
    }
    for (const [name, mutate] of Object.entries(htmlMutators)) {
      it(`reads it (${name})`, () => {
        expect(parseSantander(subject, toPlainText(mutate(body)))).toEqual(result)
      })
    }

    it('is not read as raw HTML', () => {
      expect(parseSantander(subject, body)).toBeNull()
    })
  })

  // .eml files with the same MIME and HTML structure as real Santander emails
  // (verified December 2026), with fictitious data. They go through the same
  // path as production: getPlainBody() → toPlainText() → parseSantander().
  const emlCases: { file: string; from: string; subject: string; result: ParsedEmail }[] = [
    {
      file: 'credit-purchase.eml',
      from: 'Santander <notificacion@operaciones.santander.com.mx>',
      subject: 'Pago/Compra con Tarjeta Santander',
      result: {
        kind: 'credit_purchase',
        lastFour: '1111',
        amountCents: 123456,
        date: '2027-01-07',
        merchant: 'PAGOS TIENDA FICTICIA',
      },
    },
    {
      file: 'debit-purchase.eml',
      from: 'Santander <notificacion@operaciones.santander.com.mx>',
      subject: 'Pago/Compra con Tarjeta Santander',
      result: {
        kind: 'debit_purchase',
        lastFour: '2222',
        amountCents: 34567,
        date: '2027-01-08',
        merchant: 'SUPER EJEMPLO SUC CENTRO',
      },
    },
    {
      file: 'transfer-out.eml',
      from: '"Santander" <santander@envio.santander.com.mx>',
      subject: 'Confirmación de transferencia',
      result: {
        kind: 'transfer_out',
        fromLastFour: '3333',
        toLastFour: '5555',
        toBank: 'BANCO EJEMPLO',
        amountCents: 182000,
        date: '2027-01-09',
      },
    },
    {
      // Same as transfer-out.eml but in the newer template: "Detalle" instead
      // of "Detalles", one field per line and "Importe: $$… MXP MXN".
      file: 'transfer-out-variant.eml',
      from: 'Santander <notificacion@operaciones.santander.com.mx>',
      subject: 'Confirmación de transferencia',
      result: {
        kind: 'transfer_out',
        fromLastFour: '3333',
        toLastFour: '5555',
        toBank: 'BANCO EJEMPLO',
        amountCents: 241050,
        date: '2027-01-12',
      },
    },
    {
      file: 'card-payment.eml',
      from: 'Avisos Santander <notificaciones@notificaciones.santander.com.mx>',
      subject: 'Pago de tarjeta de crédito propias.',
      result: { kind: 'card_payment', cardLastFour: '1111', date: '2027-01-10' },
    },
  ]

  for (const { file, from, subject, result } of emlCases) {
    describe(`${file} (real email structure)`, () => {
      const eml = readEml(readFileSync(join(FIXTURES, file), 'latin1'))

      it('has the real sender and subject', () => {
        expect(eml.from).toBe(from)
        expect(eml.subject).toBe(subject)
      })

      it('gets HTML from getPlainBody(), even in the text/plain part', () => {
        expect(toPlainText(eml.plainBody)).not.toBe(eml.plainBody)
      })

      it('reads it after converting the HTML', () => {
        expect(parseSantander(eml.subject, toPlainText(eml.plainBody))).toEqual(result)
      })
    })
  }

  it('reads text without accents and in other cases', () => {
    const { subject, body } = loadFixture('spei-in.txt')
    const plain = body.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
    expect(parseSantander(subject, plain)).toMatchObject({
      kind: 'spei_in',
      lastFour: '3333',
      amountCents: 50000,
      date: '2027-01-02',
    })
  })

  it('reads the card payment by its body even with another subject', () => {
    const { body } = loadFixture('card-payment.txt')
    expect(parseSantander('Aviso', body)).toEqual(expected['card-payment.txt'])
  })

  it('reads a lowercase month and "de" instead of "del"', () => {
    const { subject, body } = loadFixture('card-payment.txt')
    const text = body.replace('05 de Enero del 2027', '5 de septiembre de 2027')
    expect(parseSantander(subject, text)).toMatchObject({ date: '2027-09-05' })
  })

  it('reads a transfer without the destination bank', () => {
    const { subject, body } = loadFixture('transfer-out.txt')
    const text = body.replace(' en BANCO EJEMPLO.', '.')
    expect(parseSantander(subject, text)).toMatchObject({
      kind: 'transfer_out',
      toLastFour: '5555',
      toBank: null,
    })
  })

  for (const amount of ['$$150.00 MXP MXN', '$ $150.00 MXN MXN', '$150.00', '$$$150 MXN']) {
    it(`reads a transfer amount written as "${amount}"`, () => {
      const { subject, body } = loadFixture('transfer-out.txt')
      const text = body.replace('$150.00 MXP', () => amount)
      expect(text).toContain(amount)
      expect(parseSantander(subject, text)).toMatchObject({ kind: 'transfer_out', amountCents: 15000 })
    })
  }

  it('reads a purchase amount with a repeated dollar sign and currency', () => {
    const { subject, body } = loadFixture('credit-purchase.txt')
    const text = body.replace('$1,234.50 MXN.', () => '$$1,234.50 MXP MXN.')
    expect(text).toContain('$$1,234.50 MXP MXN.')
    expect(parseSantander(subject, text)).toEqual(expected['credit-purchase.txt'])
  })

  it('reads an SPEI amount with a repeated dollar sign and currency', () => {
    const text =
      'recibiste vía SPEI un abono por $$1.5 MXP MXN a tu cuenta terminación 3333. Fecha: 02/01/2027'
    expect(parseSantander('', text)).toMatchObject({ kind: 'spei_in', amountCents: 150 })
  })

  it('reads an SPEI without the optional detail fields', () => {
    const text =
      'recibiste vía SPEI un abono por $1.5 MXN a tu cuenta terminación 3333. Fecha: 02/01/2027'
    expect(parseSantander('', text)).toEqual({
      kind: 'spei_in',
      lastFour: '3333',
      amountCents: 150,
      date: '2027-01-02',
      bank: null,
      concept: null,
      senderLastFour: null,
    })
  })

  for (const file of ['promo.txt', 'statement.txt']) {
    it(`does not recognize ${file}`, () => {
      const { subject, body } = loadFixture(file)
      expect(parseSantander(subject, body)).toBeNull()
    })
  }

  it('does not recognize a purchase without a date', () => {
    const { subject, body } = loadFixture('credit-purchase.txt')
    expect(parseSantander(subject, body.replace('03/01/2027', ''))).toBeNull()
  })

  it('does not recognize empty text', () => {
    expect(parseSantander('', '')).toBeNull()
  })
})

describe('amountToCents', () => {
  it.each([
    ['1,234.56', 123456],
    ['85', 8500],
    ['85.5', 8550],
    ['1,000,000.00', 100000000],
  ])('%s → %i', (text, cents) => {
    expect(amountToCents(text)).toBe(cents)
  })

  it('rejects zero and junk', () => {
    expect(amountToCents('0.00')).toBeNull()
    expect(amountToCents('12.345')).toBeNull()
    expect(amountToCents('abc')).toBeNull()
  })
})

describe('findDate', () => {
  it('takes the first date of either format', () => {
    expect(findDate('el 05 de Diciembre del 2026, luego 11/12/2026')).toBe('2026-12-05')
    expect(findDate('11/12/2026 y 05 de Diciembre del 2026')).toBe('2026-12-11')
  })

  it('rejects impossible dates', () => {
    expect(findDate('31/02/2027')).toBeNull()
    expect(findDate('05 de Brumario del 2027')).toBeNull()
  })
})
