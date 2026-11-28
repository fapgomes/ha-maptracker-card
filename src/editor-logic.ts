import type { EntityConfig } from './types'

/**
 * Kept free of Lit/DOM imports so it can be tested in node.
 * Entities still selected keep their object form (name, color); new ones are
 * plain strings; an empty selection returns undefined (auto-discovery).
 */
export function mergeEntities(
  previous: Array<string | EntityConfig> | undefined,
  selected: string[],
): Array<string | EntityConfig> | undefined {
  if (selected.length === 0) return undefined
  const known = new Map<string, string | EntityConfig>()
  for (const item of previous ?? []) known.set(typeof item === 'string' ? item : item.entity, item)
  return selected.map(id => known.get(id) ?? id)
}

export function entityIds(entities: Array<string | EntityConfig> | undefined): string[] {
  return (entities ?? []).map(e => (typeof e === 'string' ? e : e.entity))
}
