import { describe, expect, it } from 'vitest'
import { emptyDayMessage, initialSliderValue, legendToggle, sliderTime, timelineMarks, useHomeView, visibleEntities } from '../src/card-logic'
import { positionAt } from '../src/points'
import { dayBounds } from '../src/time'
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

describe('sliderTime', () => {
  const { start } = dayBounds('2026-11-27', 'UTC')
  const at = (hh: number, mm: number, ss: number) => start + ((hh * 60 + mm) * 60 + ss) * 1000

  it('is the last millisecond of the selected minute', () => {
    expect(sliderTime(start, 0)).toBe(start + 59_999)
    expect(sliderTime(start, 1439)).toBe(start + 86_400_000 - 1)
  })
  it('a fix at mm:13 is the position at minute mm', () => {
    const p = pt(at(17, 23, 13))
    expect(positionAt([pt(at(17, 0, 0)), p], sliderTime(start, 17 * 60 + 23))).toBe(p)
  })
  it('a fix at the next minute is not yet there', () => {
    const early = pt(at(17, 0, 0))
    expect(positionAt([early, pt(at(17, 24, 0))], sliderTime(start, 17 * 60 + 23))).toBe(early)
  })
  it('a past day 23:59:30 fix is included at minute 1439', () => {
    const p = pt(at(23, 59, 30))
    expect(positionAt([p], sliderTime(start, 1439))).toBe(p)
  })
})

describe('legendToggle', () => {
  it('selects the clicked entity when showing all', () => {
    expect(legendToggle('all', 'person.a')).toBe('person.a')
  })
  it('switches to another entity', () => {
    expect(legendToggle('person.a', 'person.b')).toBe('person.b')
  })
  it('returns to all when clicking the selected entity', () => {
    expect(legendToggle('person.a', 'person.a')).toBe('all')
  })
  it('selects the clicked entity when the current filter is a vanished id', () => {
    expect(legendToggle('person.gone', 'person.a')).toBe('person.a')
  })
})

describe('useHomeView', () => {
  const ids = ['person.a', 'person.b']
  it('is false when zoom is unset', () => expect(useHomeView(undefined, 'all', ids)).toBe(false))
  it('is true with zoom and filter all', () => expect(useHomeView(14, 'all', ids)).toBe(true))
  it('is false with zoom and a known single entity', () => expect(useHomeView(14, 'person.a', ids)).toBe(false))
  it('is true with zoom and a vanished filter id', () => expect(useHomeView(14, 'person.gone', ids)).toBe(true))
})

describe('timelineMarks', () => {
  const dayStart = Date.UTC(2026, 10, 28)
  const p = (min: number): TrackPoint => ({ t: dayStart + min * 60000 + 13000, lastSeen: dayStart, lat: 1, lon: 2 })
  it('maps minutes onto the slider scale', () => expect(timelineMarks([p(0), p(720), p(1439)], dayStart, 1439)).toEqual([0, 720 / 1439, 1]))
  it('collapses duplicate minutes', () => expect(timelineMarks([p(5), p(5)], dayStart, 100)).toEqual([0.05]))
  it('clamps points past max (today)', () => expect(timelineMarks([p(200)], dayStart, 100)).toEqual([1]))
  it('clamps points before the day', () => expect(timelineMarks([{ ...p(0), t: dayStart - 60000 }], dayStart, 100)).toEqual([0]))
  it('returns [0] marks when max is 0', () => expect(timelineMarks([p(0), p(3)], dayStart, 0)).toEqual([0]))
  it('is empty without points', () => expect(timelineMarks([], dayStart, 1439)).toEqual([]))
})
