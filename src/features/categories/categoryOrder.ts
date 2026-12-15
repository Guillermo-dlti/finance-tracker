/** How many recently used categories the picker shows on top. */
export const RECENT_CATEGORY_COUNT = 5

/**
 * The categories used most recently, newest first, without repeats, among
 * the given options (so only those of the right kind and not archived).
 * `recentIds` are the categories of the latest transactions, newest first.
 */
export function recentCategories<C extends { id: string }>(
  options: C[],
  recentIds: (string | null)[],
  count: number = RECENT_CATEGORY_COUNT,
): C[] {
  const byId = new Map(options.map((c) => [c.id, c]))
  const recent: C[] = []
  for (const id of recentIds) {
    const category = id ? byId.get(id) : undefined
    if (category && !recent.includes(category)) recent.push(category)
    if (recent.length === count) break
  }
  return recent
}

/** Categories in alphabetical order, the way Spanish sorts (accents, ñ). */
export function byName<C extends { name: string }>(options: C[]): C[] {
  return [...options].sort((a, b) => a.name.localeCompare(b.name, 'es-MX'))
}
