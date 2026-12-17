import { useCallback, useState } from 'react'

/** Key of the last card in front of the Home carousel; cleared on sign out. */
export const ACTIVE_CARD_KEY = 'homeCardAccountId'

function read(): string | null {
  try {
    return localStorage.getItem(ACTIVE_CARD_KEY)
  } catch {
    return null
  }
}

/**
 * Index of the card in front, remembered by key (not index) so it survives
 * accounts being added, archived or reordered. Unknown keys fall back to the first.
 */
export function useActiveCard(keys: string[]): [number, (index: number) => void] {
  const [key, setKey] = useState(read)
  const found = key === null ? -1 : keys.indexOf(key)
  const index = found === -1 ? 0 : found

  const setIndex = useCallback(
    (next: number) => {
      const nextKey = keys[next]
      if (nextKey === undefined) return
      setKey(nextKey)
      try {
        localStorage.setItem(ACTIVE_CARD_KEY, nextKey)
      } catch {
        // Private mode: it just isn't remembered.
      }
    },
    [keys],
  )

  return [index, setIndex]
}
