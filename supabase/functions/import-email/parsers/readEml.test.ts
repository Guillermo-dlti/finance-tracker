// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { decodeHeader, readEml } from './readEml'

const latin1 = (text: string) => Buffer.from(text, 'utf8').toString('latin1')

describe('decodeHeader', () => {
  it('decodes Q and B encoded words', () => {
    expect(decodeHeader('=?ISO-8859-1?Q?Pago_de_cr=E9dito?=')).toBe('Pago de crédito')
    expect(decodeHeader('=?UTF-8?Q?Confirmaci=C3=B3n?= de =?UTF-8?B?w6lsZQ==?=')).toBe('Confirmación de éle')
    expect(decodeHeader('=?UTF-8?Q?uno?= =?UTF-8?Q?_dos?=')).toBe('uno dos')
  })

  it('leaves plain headers alone', () => {
    expect(decodeHeader('Pago/Compra con Tarjeta')).toBe('Pago/Compra con Tarjeta')
  })
})

describe('readEml', () => {
  it('prefers the text/plain part, like getPlainBody()', () => {
    const raw = [
      'From: Banco <avisos@example.com>',
      'Subject: Hola',
      'Content-Type: multipart/alternative;',
      '\tboundary="b1"',
      '',
      '--b1',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      'terminaci=C3=B3n con salto =',
      'suave',
      '--b1',
      'Content-Type: text/html; charset=UTF-8',
      '',
      '<p>html</p>',
      '--b1--',
      '',
    ].join('\r\n')
    expect(readEml(raw)).toEqual({
      from: 'Banco <avisos@example.com>',
      subject: 'Hola',
      plainBody: 'terminación con salto suave',
    })
  })

  it('falls back to the HTML part and decodes ISO-8859-1', () => {
    const raw = [
      'Subject: =?ISO-8859-1?Q?Aviso_=E1?=',
      'Content-Type: multipart/related; boundary=b2',
      '',
      '--b2',
      'Content-Type: text/html; charset="iso-8859-1"',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      '<p>cr=E9dito</p>',
      '--b2',
      'Content-Type: image/gif',
      'Content-Transfer-Encoding: base64',
      '',
      'R0lGODlhAQABAAAAACw=',
      '--b2--',
    ].join('\n')
    expect(readEml(raw)).toMatchObject({ subject: 'Aviso á', plainBody: '<p>crédito</p>' })
  })

  it('reads a single 8bit UTF-8 part', () => {
    const raw = latin1('Subject: x\nContent-Type: text/html; charset="utf-8"\nContent-Transfer-Encoding: 8bit\n\n<p>operación</p>\n')
    expect(readEml(raw).plainBody).toBe('<p>operación</p>\n')
  })

  it('decodes base64 text', () => {
    const raw = `Content-Type: text/plain; charset=utf-8\nContent-Transfer-Encoding: base64\n\n${Buffer.from('dépósito').toString('base64')}\n`
    expect(readEml(raw).plainBody).toBe('dépósito')
  })
})
