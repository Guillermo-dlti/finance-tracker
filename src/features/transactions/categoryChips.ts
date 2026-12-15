/** How many categories the quick entry shows before "Ver todas". */
export const QUICK_CATEGORY_COUNT = 7

/**
 * Categories for the quick entry chips: the most used among the recent
 * transactions first (ties keep the given order), filled up with the rest in
 * their order, plus the chosen one if it was left out. `hasMore` says whether
 * "Ver todas" would show anything else.
 */
export function quickCategories<C extends { id: string }>(
  options: C[],
  recentCategoryIds: (string | null)[],
  chosenId: string | null,
  count: number = QUICK_CATEGORY_COUNT,
): { shown: C[]; hasMore: boolean } {
  const uses = new Map<string, number>()
  for (const id of recentCategoryIds) {
    if (id) uses.set(id, (uses.get(id) ?? 0) + 1)
  }
  const position = new Map(options.map((c, i) => [c.id, i]))
  const ranked = [...options].sort(
    (a, b) =>
      (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0) ||
      (position.get(a.id) ?? 0) - (position.get(b.id) ?? 0),
  )
  const shown = ranked.slice(0, count)
  const chosen = options.find((c) => c.id === chosenId)
  if (chosen && !shown.includes(chosen)) shown.push(chosen)
  return { shown, hasMore: shown.length < options.length }
}

/** Every category, keeping the quick ones first so the chips don't jump. */
export function allCategories<C extends { id: string }>(options: C[], shown: C[]): C[] {
  return [...shown, ...options.filter((c) => !shown.includes(c))]
}
