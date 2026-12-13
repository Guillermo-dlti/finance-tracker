// Test helper: reads a raw .eml file the way the Gmail Apps Script sees it.
//
// Pure TypeScript (TextDecoder, atob). The import function does not use it:
// it is only for tests with .eml fixtures, so they go through the same path
// as a real email: getPlainBody() → toPlainText() → parseSantander().

export interface Eml {
  from: string
  subject: string
  /** What Gmail's getPlainBody() returns: the text/plain part, else the HTML. */
  plainBody: string
}

interface Part {
  headers: Record<string, string>
  body: string
}

/** Latin-1 string (one char per byte) → bytes. */
function bytesOf(binary: string): Uint8Array {
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i) & 0xff
  return bytes
}

function decodeText(bytes: Uint8Array, charset: string | undefined): string {
  return new TextDecoder(charset?.toLowerCase() || 'utf-8').decode(bytes)
}

function splitPart(raw: string): Part {
  const match = /\r?\n\r?\n/.exec(raw)
  const head = match ? raw.slice(0, match.index) : raw
  const body = match ? raw.slice(match.index + match[0].length) : ''
  const headers: Record<string, string> = {}
  for (const line of head.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const field = /^([\w-]+):\s*(.*)$/.exec(line)
    if (field && !(field[1].toLowerCase() in headers)) headers[field[1].toLowerCase()] = field[2].trim()
  }
  return { headers, body }
}

function param(header: string, name: string): string | undefined {
  return new RegExp(String.raw`${name}\s*=\s*(?:"([^"]*)"|([^;\s]+))`, 'i').exec(header)?.slice(1).find(Boolean)
}

function decodeQuotedPrintable(body: string): Uint8Array {
  const text = body.replace(/=\r?\n/g, '')
  const out: number[] = []
  for (let i = 0; i < text.length; i++) {
    const hex = text.slice(i + 1, i + 3)
    if (text[i] === '=' && /^[0-9A-F]{2}$/i.test(hex)) {
      out.push(Number.parseInt(hex, 16))
      i += 2
    } else {
      out.push(text.charCodeAt(i) & 0xff)
    }
  }
  return Uint8Array.from(out)
}

function decodeBody(part: Part): string {
  const encoding = (part.headers['content-transfer-encoding'] ?? '').toLowerCase()
  const charset = param(part.headers['content-type'] ?? '', 'charset')
  let bytes: Uint8Array
  if (encoding === 'base64') bytes = bytesOf(atob(part.body.replace(/\s/g, '')))
  else if (encoding === 'quoted-printable') bytes = decodeQuotedPrintable(part.body)
  else bytes = bytesOf(part.body)
  return decodeText(bytes, charset)
}

/** Decodes RFC 2047 encoded words: =?charset?Q?…?= and =?charset?B?…?=. */
export function decodeHeader(value: string): string {
  return value
    .replace(/(\?=)\s+(=\?)/g, '$1$2')
    .replace(/=\?([^?]+)\?([QB])\?([^?]*)\?=/gi, (_, charset: string, kind: string, text: string) => {
      const bytes =
        kind.toUpperCase() === 'B'
          ? bytesOf(atob(text))
          : decodeQuotedPrintable(text.replace(/_/g, ' '))
      return decodeText(bytes, charset)
    })
}

/** Leaf parts in order, as { type, text }. */
function leaves(part: Part): { type: string; part: Part }[] {
  const contentType = part.headers['content-type'] ?? 'text/plain'
  const type = contentType.split(';')[0].trim().toLowerCase()
  const boundary = param(contentType, 'boundary')
  if (!type.startsWith('multipart/') || !boundary) return [{ type, part }]

  const result: { type: string; part: Part }[] = []
  for (const chunk of part.body.split(`--${boundary}`).slice(1)) {
    if (chunk.startsWith('--')) break
    // The line break before a boundary belongs to the delimiter, not the body.
    result.push(...leaves(splitPart(chunk.replace(/^\r?\n/, '').replace(/\r?\n$/, ''))))
  }
  return result
}

/** Reads an .eml file given as a binary (latin1) string, to keep 8bit bytes. */
export function readEml(binary: string): Eml {
  const message = splitPart(binary)
  const parts = leaves(message)
  const chosen = parts.find((p) => p.type === 'text/plain') ?? parts.find((p) => p.type === 'text/html')
  const header = (name: string) => decodeHeader(decodeText(bytesOf(message.headers[name] ?? ''), 'utf-8'))
  return {
    from: header('from'),
    subject: header('subject'),
    plainBody: chosen ? decodeBody(chosen.part) : '',
  }
}
