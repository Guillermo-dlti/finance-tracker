// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodeEntities, htmlToText, looksLikeHtml, toPlainText } from './htmlToText'

describe('looksLikeHtml', () => {
  it('detects documents and fragments', () => {
    expect(looksLikeHtml('<html><body>Hola</body></html>')).toBe(true)
    expect(looksLikeHtml('<meta charset="utf-8">\n<table><tr><td>x</td></tr></table>')).toBe(true)
    expect(looksLikeHtml('Hola<br>adiós')).toBe(true)
    expect(looksLikeHtml('<P STYLE="margin:0">Hola</P>')).toBe(true)
  })

  it('does not flag plain text', () => {
    expect(looksLikeHtml('Estimado Cliente:\nTe informamos…')).toBe(false)
    expect(looksLikeHtml('monto < $100 y > $50')).toBe(false)
    expect(looksLikeHtml('escribe a <cliente@example.com>')).toBe(false)
  })
})

describe('decodeEntities', () => {
  it('decodes named entities', () => {
    expect(decodeEntities('dep&oacute;sito &Aacute;&ntilde;&Ntilde;&uuml; a&nbsp;b &amp; &quot;x&quot;')).toBe(
      'depósito ÁñÑü a\u00a0b & "x"',
    )
    expect(decodeEntities('&zwnj;&bull;&iquest;')).toBe('\u200c•¿')
  })

  it('decodes decimal and hexadecimal entities', () => {
    expect(decodeEntities('terminaci&#243;n &#xE1;&#Xe9; &#36;')).toBe('terminación áé $')
  })

  it('leaves unknown and invalid entities as they are', () => {
    expect(decodeEntities('&foo; &#0; &#xD800; &#99999999; & suelto')).toBe(
      '&foo; &#0; &#xD800; &#99999999; & suelto',
    )
  })

  it('decodes only once', () => {
    expect(decodeEntities('&amp;nbsp;')).toBe('&nbsp;')
  })
})

describe('htmlToText', () => {
  it('drops head, style, script and comments', () => {
    const html = `<head><title>Título</title><style>p{color:red}</style></head>
<!-- comentario $9.99 -->
<body><style type="text/css">.x{}</style><script>var a = "<p>no</p>"</script><p>Hola</p></body>`
    expect(htmlToText(html)).toBe('Hola')
  })

  it('turns br, p, div, td and tr into line breaks', () => {
    expect(htmlToText('<p>uno</p><p>dos</p>tres<br>cuatro<br/>cinco<div>seis</div>')).toBe(
      'uno\n\ndos\ntres\ncuatro\ncinco\nseis',
    )
    expect(htmlToText('<table><tr><td>Fecha:</td><td>01/01/2027</td></tr></table>')).toBe(
      'Fecha:\n\n01/01/2027',
    )
  })

  it('removes other tags but keeps their text on the same line', () => {
    expect(htmlToText('<p><strong>estimado</strong> <span class="a">cliente</span>, hola</p>')).toBe(
      'estimado cliente, hola',
    )
  })

  it('does not turn escaped markup into tags', () => {
    expect(htmlToText('<p>&lt;b&gt;negritas&lt;/b&gt;</p>')).toBe('<b>negritas</b>')
  })

  it('collapses spaces and blank lines', () => {
    expect(htmlToText('<div>  a \t  b&nbsp;&nbsp;c </div>\n\n\n\n<div>&zwnj;&nbsp;&zwnj;</div>\n\n<div>d</div>')).toBe(
      'a b c\n\nd',
    )
  })

  it('converts the HTML deposit fixture to readable text', () => {
    const raw = readFileSync(join(import.meta.dirname, 'parsers', 'fixtures', 'santander', 'spei-in.html'), 'utf8')
    const text = htmlToText(raw.replace(/^Subject:.*\r?\n\r?\n/, ''))
    expect(text).not.toMatch(/[<>]/)
    expect(text).not.toContain('Has recibido') // the <title> was in <head>
    expect(text).not.toContain('9999') // nor the <style>
    expect(text).toContain(
      'estimado cliente, recibiste vía SPEI un abono por $2,750.00 MXN a tu cuenta terminación 3333.',
    )
    expect(text).toContain('Fecha:\n\n06/01/2027')
    expect(text).toContain('Concepto de pago:\n\nPago de prueba HTML\n\nEl depósito ya se encuentra')
    expect(text).toContain('• Desde tu celular con la App Santander.')
  })
})

describe('toPlainText', () => {
  it('leaves plain text untouched', () => {
    const text = 'Estimado Cliente:\n\nmonto < $100 &amp; más  espacios\n'
    expect(toPlainText(text)).toBe(text)
  })

  it('converts HTML', () => {
    expect(toPlainText('<p>Hola&nbsp;mundo</p>')).toBe('Hola mundo')
  })
})
