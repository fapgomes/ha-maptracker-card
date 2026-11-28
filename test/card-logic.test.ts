import { describe, expect, it } from 'vitest'
import { emptyDayMessage, initialSliderValue, visibleEntities } from '../src/card-logic'
import type { ResolvedEntity, TrackPoint } from '../src/types'

const ent = (id: string): ResolvedEntity => ({ entity_id: id, name: id, color: '#fff', initials: 'X' })
const pt = (t: number): TrackPoint => ({ t, lastSeen: t, lat: 1, lon: 2 })
const a = ent('device_tracker.a')
const b = ent('device_tracker.b')

describe('visibleEntities', () => {
  it('all returns every entity', () => {
    expect(visibleEntities([a, b], 'all')).toEqual([a, b])
  })
  it('an entity id returns only that entity', () => {
    expect(visibleEntities([a, b], b.entity_id)).toEqual([b])
  })
  it('an id that no longer exists falls back to all', () => {
    expect(visibleEntities([a, b], 'device_tracker.gone')).toEqual([a, b])
  })
})

describe('emptyDayMessage', () => {
  it('true when no visible device has points', () => {
    expect(emptyDayMessage({ [a.entity_id]: [], [b.entity_id]: [] }, [a, b])).toBe(true)
  })
  it('ignores points of devices that are not visible', () => {
    expect(emptyDayMessage({ [a.entity_id]: [], [b.entity_id]: [pt(1)] }, [a])).toBe(true)
  })
  it('false when a visible device has points', () => {
    expect(emptyDayMessage({ [a.entity_id]: [pt(1)], [b.entity_id]: [] }, [a])).toBe(false)
  })
})

describe('initialSliderValue', () => {
  const now = Date.UTC(2026, 11, 1)
  it('a past day starts at its last minute', () => {
    expect(initialSliderValue('2026-11-20', 'Europe/Lisbon', now)).toBe(1439)
  })
  it('the autumn DST day has 1500 minutes', () => {
    expect(initialSliderValue('2026-10-25', 'Europe/Lisbon', now)).toBe(1499)
  })
})
