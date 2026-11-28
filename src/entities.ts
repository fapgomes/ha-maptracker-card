import type { HomeAssistant } from './ha-types'
import type { EntityConfig, MapTrackerCardConfig, ResolvedEntity } from './types'

/** Distinct colours that stay legible on light and dark map tiles. */
export const PALETTE: readonly string[] = [
  '#e53935', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa',
  '#00acc1', '#d81b60', '#6d4c41', '#3949ab', '#7cb342',
]

type States = Pick<HomeAssistant, 'states'>

const warned = new Set<string>()

function friendlyName(hass: States, entityId: string): string {
  const fn = hass.states[entityId]?.attributes.friendly_name
  return typeof fn === 'string' && fn ? fn : entityId
}

export function discoverTrackers(hass: States): string[] {
  return Object.values(hass.states)
    .filter(s => s.entity_id.startsWith('device_tracker.') && s.attributes.source_type === 'gps')
    .map(s => s.entity_id)
    .sort((a, b) => friendlyName(hass, a).localeCompare(friendlyName(hass, b)))
}

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return ''
  const letters = words.length === 1 ? Array.from(words[0]).slice(0, 2) : [Array.from(words[0])[0], Array.from(words[1])[0]]
  return letters.join('').toUpperCase()
}

export function resolveEntities(config: MapTrackerCardConfig, hass: States): ResolvedEntity[] {
  const items: EntityConfig[] = config.entities?.length
    ? config.entities.map(e => (typeof e === 'string' ? { entity: e } : e))
    : discoverTrackers(hass).map(entity => ({ entity }))
  const out: ResolvedEntity[] = []
  items.forEach((item, i) => {
    const state = hass.states[item.entity]
    if (!state) {
      if (!warned.has(item.entity)) {
        warned.add(item.entity)
        console.warn(`maptracker-card: entity not found: ${item.entity}`)
      }
      return
    }
    const name = item.name || friendlyName(hass, item.entity)
    const picture = state.attributes.entity_picture
    out.push({
      entity_id: item.entity,
      name,
      color: item.color || PALETTE[i % PALETTE.length],
      picture: typeof picture === 'string' && picture ? picture : undefined,
      initials: initialsOf(name),
    })
  })
  return out
}
