import type { EntityConfig } from './types'

/**
 * Kept free of Lit/DOM imports so it can be tested in node.
 * Entities still selected keep their object form (name, color); new ones are
 * plain strings; an empty selection returns undefined (auto-discovery).
 * While auto-discovery is on, the editor shows the discovered trackers: if
 * that list comes back untouched (another field changed), auto-discovery stays.
 */
export function mergeEntities(
  previous: Array<string | EntityConfig> | undefined,
  selected: string[],
  discovered: string[] = [],
): Array<string | EntityConfig> | undefined {
  if (selected.length === 0) return undefined
  if ((previous ?? []).length === 0 && sameList(selected, discovered)) return undefined
  const known = new Map<string, string | EntityConfig>()
  for (const item of previous ?? []) known.set(typeof item === 'string' ? item : item.entity, item)
  return selected.map(id => known.get(id) ?? id)
}

export function entityIds(entities: Array<string | EntityConfig> | undefined): string[] {
  return (entities ?? []).map(e => (typeof e === 'string' ? e : e.entity))
}

/** Entities the editor shows: the configured ones, or the discovered trackers when unset. */
export function displayedEntities(
  entities: Array<string | EntityConfig> | undefined,
  discovered: string[],
): string[] {
  const ids = entityIds(entities)
  return ids.length ? ids : [...discovered]
}

function sameList(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i])
}
