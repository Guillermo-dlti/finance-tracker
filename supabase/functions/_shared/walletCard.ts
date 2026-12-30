// How the card names that Wallet sends are compared, in ingest-event and in
// the app. Apple does not promise the name is written the same way every time.

export interface WalletCardName {
  card_name: string
  account_id: string
}

/**
 * The comparable form of a name: without accents, ®™©, invisible characters,
 * extra spaces or case. Look-alike characters (non-breaking space, full width)
 * become the plain ones.
 */
export function cardKey(name: string): string {
  return name
    .replace(/[®™©℠\u200b-\u200f\u2060\ufeff]/g, '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

/** A last-digits ending: "•••• 1111", "(··1111)", "xx1111", "terminación 1111". */
const SUFFIX = /[\s([-]*(?:(?:[•·∙●*]|x{2,}|\.{2,}|termina(?:cion|da)?(?: en)?)\s*)+(\d{4,5})[)\]]?$/

function splitSuffix(key: string): { base: string; digits: string | null } {
  const match = SUFFIX.exec(key)
  if (!match || match.index === 0) return { base: key, digits: null }
  return { base: key.slice(0, match.index), digits: match[1] }
}

/**
 * The mapping of a card: the same name or, failing that, the same name where
 * only one of the two carries the last digits. Different digits are different
 * cards, and when that leaves more than one account there is no match.
 */
export function findWalletCard<T extends WalletCardName>(name: string, cards: T[]): T | undefined {
  const key = cardKey(name)
  const exact = cards.find((c) => cardKey(c.card_name) === key)
  if (exact) return exact

  const wanted = splitSuffix(key)
  const close = cards.filter((c) => {
    const other = splitSuffix(cardKey(c.card_name))
    return other.base === wanted.base && (other.digits === null || wanted.digits === null)
  })
  return new Set(close.map((c) => c.account_id)).size === 1 ? close[0] : undefined
}
