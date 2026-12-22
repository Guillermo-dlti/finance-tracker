// Text as the Edge Functions store it in transactions (description, merchant).

const MAX_TEXT = 200

/** Single spaces, trimmed, at most 200 characters. */
export function normalizeText(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT)
}
