import { describe, expect, it } from 'vitest'
import { appendPoint, isStale, normalizeHistory, pointFromState, positionAt, splitAt, timeSpan } from '../src/points'
import type { HistoryState } from '../src/ha-types'
import type { TrackPoint } from '../src/types'

const DAY = Date.UTC(2026, 10, 20)
const DAY_END = DAY + 86400e3
const at = (h: number, m = 0) => Date.UTC(2026, 10, 20, h, m)
const sec = (ms: number) => ms / 1000
const st = (ms: number, a: Record<string, unknown> | undefined, s = 'home'): HistoryState => ({ s, a, lu: sec(ms) })
const home = { latitude: 41.5, longitude: -8.4 }
const away = { latitude: 41.6, longitude: -8.5 }

describe('normalizeHistory', () => {
  const states = [
    st(at(8), home), st(at(8, 16), home), st(at(8, 32), home), st(at(8, 40), away, 'not_home'),
  ]
  it('merges consecutive equal coordinates', () => {
    const pts = normalizeHistory(states, DAY, DAY_END)
    expect(pts).toHaveLength(2)
    expect(pts[0].t).toBe(at(8))
    expect(pts[0].lastSeen).toBe(at(8, 32))
    expect(pts[0].zone).toBe('home')
    expect(pts[1].zone).toBeUndefined()
  })
  it('isStale uses lastSeen', () => {
    const [first] = normalizeHistory(states, DAY, DAY_END)
    expect(isStale(first, at(8, 35), 30)).toBe(false)
    expect(isStale(first, at(9, 10), 30)).toBe(true)
  })
  it('prefers location_time', () => {
    const pts = normalizeHistory(
      [st(at(11), { ...home, location_time: '2026-11-20T09:00:00+00:00' })], DAY, DAY_END)
    expect(pts[0].t).toBe(Date.UTC(2026, 10, 20, 9))
  })
  it('ignores invalid coordinates', () => {
    const bad = [
      st(at(1), undefined), st(at(2), {}), st(at(3), { latitude: '41.5', longitude: -8 }),
      st(at(4), { latitude: null, longitude: -8 }), st(at(5), { latitude: NaN, longitude: -8 }),
    ]
    expect(normalizeHistory(bad, DAY, DAY_END)).toEqual([])
  })
  it('applies maxAccuracy', () => {
    const s = [st(at(1), { ...home, gps_accuracy: 500 }), st(at(2), { ...away, gps_accuracy: 20 })]
    const pts = normalizeHistory(s, DAY, DAY_END, { maxAccuracy: 200 })
    expect(pts).toHaveLength(1)
    expect(pts[0].accuracy).toBe(20)
    expect(normalizeHistory(s, DAY, DAY_END)).toHaveLength(2)
  })
  it('inherited state starts at dayStart', () => {
    const pts = normalizeHistory([st(DAY - 3600e3, home), st(at(5), away)], DAY, DAY_END)
    expect(pts[0].t).toBe(DAY)
    expect(pts[0].lastSeen).toBe(DAY)
    const lt = '2026-11-19T20:00:00+00:00'
    const p2 = normalizeHistory([st(DAY - 3600e3, { ...home, location_time: lt })], DAY, DAY_END)
    expect(p2[0].t).toBe(DAY)
    expect(p2[0].lastSeen).toBe(Date.parse(lt))
  })
  it('drops points outside the day and sorts', () => {
    const pts = normalizeHistory(
      [st(at(5), away), st(at(3), home), st(DAY_END, home), st(DAY_END + 1000, away)], DAY, DAY_END)
    expect(pts.map((p) => p.t)).toEqual([at(3), at(5)])
  })
  it('empty input', () => {
    expect(normalizeHistory([], DAY, DAY_END)).toEqual([])
  })
})

describe('pointFromState', () => {
  const base = { state: 'home', attributes: { ...home }, last_updated: '2026-11-20T10:00:00+00:00' }
  it('builds a point', () => {
    const p = pointFromState({ ...base, attributes: { ...home, gps_accuracy: 5 } })
    expect(p).toEqual({ t: at(10), lastSeen: at(10), lat: 41.5, lon: -8.4, accuracy: 5, zone: 'home' })
  })
  it('uses location_time when valid', () => {
    const p = pointFromState({ ...base, attributes: { ...home, location_time: '2026-11-20T09:00:00+00:00' } })
    expect(p?.t).toBe(at(9))
  })
  it('rejects bad coords or accuracy', () => {
    expect(pointFromState({ ...base, attributes: {} })).toBeUndefined()
    expect(pointFromState({ ...base, attributes: { latitude: '1', longitude: 2 } })).toBeUndefined()
    expect(pointFromState({ ...base, attributes: { ...home, gps_accuracy: 500 } }, { maxAccuracy: 200 })).toBeUndefined()
  })
})

const P = (t: number, lat = 1, lon = 1, lastSeen = t): TrackPoint => ({ t, lastSeen, lat, lon })

describe('positionAt / splitAt', () => {
  const pts = [P(10, 1), P(20, 2), P(30, 3)]
  it('positionAt', () => {
    expect(positionAt(pts, 5)).toBeUndefined()
    expect(positionAt(pts, 20)).toBe(pts[1])
    expect(positionAt(pts, 25)).toBe(pts[1])
    expect(positionAt(pts, 99)).toBe(pts[2])
  })
  it('splitAt middle', () => {
    const { past, future } = splitAt(pts, 25)
    expect(past).toEqual([pts[0], pts[1]])
    expect(future).toEqual([pts[1], pts[2]])
    expect(past[past.length - 1]).toBe(future[0])
  })
  it('splitAt before and after', () => {
    expect(splitAt(pts, 5)).toEqual({ past: [], future: pts })
    expect(splitAt(pts, 99).future).toEqual([pts[2]])
  })
})

describe('appendPoint', () => {
  it('same coords updates lastSeen without mutating', () => {
    const input = [P(10, 1, 1)]
    const out = appendPoint(input, P(20, 1, 1))
    expect(out).toHaveLength(1)
    expect(out[0].t).toBe(10)
    expect(out[0].lastSeen).toBe(20)
    expect(input[0].lastSeen).toBe(10)
    expect(out).not.toBe(input)
  })
  it('older t is ignored', () => {
    const input = [P(10, 1, 1), P(20, 2, 2)]
    const out = appendPoint(input, P(15, 3, 3))
    expect(out).toEqual(input)
    expect(out).not.toBe(input)
  })
  it('new coords append; empty input', () => {
    expect(appendPoint([P(10, 1, 1)], P(20, 2, 2))).toHaveLength(2)
    const p = P(1)
    expect(appendPoint([], p)).toEqual([p])
  })
})

describe('timeSpan', () => {
  const fmt = (ms: number) => new Date(ms).toISOString().slice(11, 16)
  const pt = (t: number, lastSeen: number): TrackPoint => ({ t, lastSeen, lat: 41.5, lon: -8.4 })
  it('gives a single time for a position reported once', () => {
    expect(timeSpan(pt(at(14, 32), at(14, 32)), fmt)).toBe('14:32')
  })
  it('gives the range for a position the device stayed at', () => {
    expect(timeSpan(pt(at(14, 32), at(15, 10)), fmt)).toBe('14:32 – 15:10')
  })
  it('gives a single time when both ends fall in the same minute', () => {
    expect(timeSpan(pt(at(14, 32), at(14, 32) + 40e3), fmt)).toBe('14:32')
  })
  it('gives a single time when the last report predates the point', () => {
    expect(timeSpan(pt(DAY, DAY - 3600e3), fmt)).toBe('00:00')
  })
})
