import { describe, expect, it, vi } from 'vitest'
import { DayHistory } from '../src/history'
import type { HistoryResponse } from '../src/ha-types'

const DAY = '2026-11-28'
const START = Date.parse('2026-11-28T00:00:00Z')
const NOW = Date.parse('2026-11-28T12:00:00Z')
const iso = (ms: number) => new Date(ms).toISOString()

const resp: HistoryResponse = {
  'device_tracker.a': [
    { s: 'not_home', a: { latitude: 1, longitude: 2 }, lu: (START + 3_600_000) / 1000 },
  ],
}

function make(response: HistoryResponse = resp) {
  const callWS = vi.fn(async (_msg: Record<string, unknown>) => response as never)
  return { callWS, h: new DayHistory(callWS as never) }
}

const live = (lat: number, lon: number, at: number) => ({
  state: 'not_home', attributes: { latitude: lat, longitude: lon }, last_updated: iso(at),
})

describe('DayHistory', () => {
  it('sends the exact WS message', async () => {
    const { callWS, h } = make()
    await h.load(DAY, 'UTC', ['device_tracker.b', 'device_tracker.a'], NOW)
    expect(callWS).toHaveBeenCalledWith({
      type: 'history/history_during_period',
      start_time: iso(START),
      end_time: iso(NOW),
      entity_ids: ['device_tracker.b', 'device_tracker.a'],
      minimal_response: false,
      no_attributes: false,
      significant_changes_only: false,
    })
  })

  it('caps end_time at the day end for past days', async () => {
    const { callWS, h } = make()
    await h.load(DAY, 'UTC', ['device_tracker.a'], START + 3 * 86_400_000)
    expect(callWS.mock.calls[0][0]).toMatchObject({ end_time: iso(START + 86_400_000) })
  })

  it('shares one call between repeated and concurrent loads', async () => {
    const { callWS, h } = make()
    const [x] = await Promise.all([
      h.load(DAY, 'UTC', ['device_tracker.a'], NOW),
      h.load(DAY, 'UTC', ['device_tracker.a'], NOW),
    ])
    await h.load(DAY, 'UTC', ['device_tracker.a'], NOW)
    expect(callWS).toHaveBeenCalledTimes(1)
    expect(x['device_tracker.a']).toHaveLength(1)
  })

  it('returns [] for entities absent from the response', async () => {
    const { h } = make()
    const r = await h.load(DAY, 'UTC', ['device_tracker.a', 'device_tracker.z'], NOW)
    expect(r['device_tracker.z']).toEqual([])
    expect(Object.keys(r).sort()).toEqual(['device_tracker.a', 'device_tracker.z'])
  })

  it('rejects with the same error and retries on the next call', async () => {
    const err = new Error('boom')
    const callWS = vi.fn().mockRejectedValueOnce(err).mockResolvedValue(resp)
    const h = new DayHistory(callWS as never)
    await expect(h.load(DAY, 'UTC', ['device_tracker.a'], NOW)).rejects.toBe(err)
    const r = await h.load(DAY, 'UTC', ['device_tracker.a'], NOW)
    expect(callWS).toHaveBeenCalledTimes(2)
    expect(r['device_tracker.a']).toHaveLength(1)
  })

  it('applyLive adds a point for new coordinates', async () => {
    const { h } = make()
    await h.load(DAY, 'UTC', ['device_tracker.a'], NOW)
    expect(h.applyLive(DAY, 'device_tracker.a', live(3, 4, NOW))).toBe(true)
    const r = await h.load(DAY, 'UTC', ['device_tracker.a'], NOW)
    expect(r['device_tracker.a']).toHaveLength(2)
  })

  it('applyLive updates lastSeen for the same coordinates', async () => {
    const { h } = make()
    await h.load(DAY, 'UTC', ['device_tracker.a'], NOW)
    expect(h.applyLive(DAY, 'device_tracker.a', live(1, 2, NOW))).toBe(true)
    const r = await h.load(DAY, 'UTC', ['device_tracker.a'], NOW)
    expect(r['device_tracker.a']).toHaveLength(1)
    expect(r['device_tracker.a'][0].lastSeen).toBe(NOW)
  })

  it('applyLive ignores older reports', async () => {
    const { h } = make()
    await h.load(DAY, 'UTC', ['device_tracker.a'], NOW)
    expect(h.applyLive(DAY, 'device_tracker.a', live(3, 4, START + 60_000))).toBe(false)
  })

  it('applyLive returns false without cache, other entity or invalid state', async () => {
    const { h } = make()
    expect(h.applyLive(DAY, 'device_tracker.a', live(3, 4, NOW))).toBe(false)
    await h.load(DAY, 'UTC', ['device_tracker.a'], NOW)
    expect(h.applyLive(DAY, 'device_tracker.x', live(3, 4, NOW))).toBe(false)
    expect(h.applyLive(DAY, 'device_tracker.a', { state: 'unknown', attributes: {}, last_updated: iso(NOW) })).toBe(false)
  })

  it('peek reflects consecutive live updates', async () => {
    const { h } = make()
    const ids = ['device_tracker.a']
    expect(h.peek(DAY, ids)).toBeUndefined()
    await h.load(DAY, 'UTC', ids, NOW)
    expect(h.applyLive(DAY, ids[0], live(3, 4, NOW))).toBe(true)
    expect(h.peek(DAY, ids)?.[ids[0]]).toHaveLength(2)
    expect(h.applyLive(DAY, ids[0], live(5, 6, NOW + 60_000))).toBe(true)
    const r = h.peek(DAY, ids) as Record<string, unknown[]>
    expect(r[ids[0]]).toHaveLength(3)
  })

  it('invalidate drops every cache entry of the day, so the next load queries again', async () => {
    const { callWS, h } = make()
    await h.load(DAY, 'UTC', ['device_tracker.a'], NOW)
    await h.load(DAY, 'UTC', ['device_tracker.a', 'device_tracker.b'], NOW)
    await h.load('2026-11-27', 'UTC', ['device_tracker.a'], NOW)
    expect(callWS).toHaveBeenCalledTimes(3)
    h.invalidate(DAY)
    expect(h.peek(DAY, ['device_tracker.a'])).toBeUndefined()
    expect(h.peek('2026-11-27', ['device_tracker.a'])).toBeDefined()
    await h.load(DAY, 'UTC', ['device_tracker.a'], NOW)
    expect(callWS).toHaveBeenCalledTimes(4)
  })
})
