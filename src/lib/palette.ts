// Category colors. Expense categories never share a color (a unique index in
// the database enforces it), so the budget bar and charts can tell them apart.
//
// Fixed order, chosen with the dataviz palette validator: the first 12 are at
// least ΔE 15 apart (OKLab ×100, normal vision) from each other, the 16 at
// least ~11, and the order passes the validator for neighbors. No grays (reserved for "Otras" and what is left) and no red
// (reserved for "Te pasaste"). With 16 colors no palette is safe for every
// color-vision pair, so color never goes alone: the bar labels segments with
// the emoji and the lists repeat names and amounts.
export const CATEGORY_PALETTE = [
  '#257de0',
  '#ed990e',
  '#843f0f',
  '#ed7de5',
  '#139948',
  '#74289f',
  '#45c1d4',
  '#ab6595',
  '#86c42d',
  '#a27825',
  '#306324',
  '#1a588f',
  '#935fdc',
  '#a22783',
  '#9196e2',
  '#544dc8',
] as const

/** Spanish names for the color picker (screen readers). */
export const COLOR_NAMES: Record<string, string> = {
  '#257de0': 'azul',
  '#ed990e': 'naranja',
  '#843f0f': 'café',
  '#ed7de5': 'rosa',
  '#139948': 'verde',
  '#74289f': 'morado',
  '#45c1d4': 'celeste',
  '#ab6595': 'malva',
  '#86c42d': 'lima',
  '#a27825': 'ocre',
  '#306324': 'verde oscuro',
  '#1a588f': 'azul marino',
  '#935fdc': 'violeta',
  '#a22783': 'magenta',
  '#9196e2': 'lavanda',
  '#544dc8': 'índigo',
}

const DARK_TEXT = '#111827'
const LIGHT_TEXT = '#ffffff'

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** White or dark text, whichever reads better on the given background color. */
export function textColorOn(background: string): string {
  return contrast(background, LIGHT_TEXT) >= contrast(background, DARK_TEXT) ? LIGHT_TEXT : DARK_TEXT
}

/** Palette colors already used by other active expense categories. */
export function usedExpenseColors(
  categories: { id: string; kind: string; color: string; archived: boolean }[],
  exceptId?: string,
): Map<string, string> {
  const used = new Map<string, string>()
  for (const c of categories) {
    if (c.kind === 'expense' && !c.archived && c.id !== exceptId) used.set(c.color.toLowerCase(), c.id)
  }
  return used
}

/** First palette color no other active expense category uses, or null if all are taken. */
export function firstFreeColor(used: Map<string, string>): string | null {
  return CATEGORY_PALETTE.find((c) => !used.has(c)) ?? null
}
