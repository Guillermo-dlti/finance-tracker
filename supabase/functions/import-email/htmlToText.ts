// Converts an HTML email body to readable plain text.
//
// Some Santander emails have no text/plain part, so Gmail's getPlainBody()
// returns the whole HTML. The importer converts it before the parser, and the
// app uses the same code to show failed emails.
//
// Pure TypeScript (no Deno or npm imports): runs in the Edge Function, in
// Vitest and in the browser.

const HTML_TAG = /<(?:!doctype|html|head|body|meta|table|tbody|tr|td|th|div|p|br|span|strong|img)\b[^>]*>/i

/** True if the text looks like an HTML document or fragment. */
export function looksLikeHtml(text: string): boolean {
  return HTML_TAG.test(text)
}

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: '\u00a0',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  Aacute: 'Á',
  Eacute: 'É',
  Iacute: 'Í',
  Oacute: 'Ó',
  Uacute: 'Ú',
  ntilde: 'ñ',
  Ntilde: 'Ñ',
  uuml: 'ü',
  Uuml: 'Ü',
  iexcl: '¡',
  iquest: '¿',
  zwnj: '\u200c',
  zwj: '\u200d',
  shy: '\u00ad',
  bull: '•',
  middot: '·',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  laquo: '«',
  raquo: '»',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  euro: '€',
  copy: '©',
  reg: '®',
  deg: '°',
}

/** Decodes named (&aacute;) and numeric (&#225; &#xE1;) entities. Unknown ones stay as they are. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);/gi, (entity, name: string) => {
    if (name[0] === '#') {
      const hex = name[1] === 'x' || name[1] === 'X'
      const code = Number.parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10)
      const valid = code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
      return valid ? String.fromCodePoint(code) : entity
    }
    return NAMED_ENTITIES[name] ?? entity
  })
}

export function htmlToText(html: string): string {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<head\b[\s\S]*?<\/head\s*>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style\s*>/gi, '')
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<\/?(?:br|p|div|td|tr)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')

  return decodeEntities(text)
    .split(/\r?\n|\r/)
    .map((line) => line.replace(/(?:[ \t\f\v\u00a0\u200b\u200c\u2060\ufeff\u00ad]|\u200d)+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** The body as plain text: converted if it is HTML, untouched otherwise. */
export function toPlainText(body: string): string {
  return looksLikeHtml(body) ? htmlToText(body) : body
}
