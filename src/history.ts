import type { HistoryResponse, HomeAssistant } from './ha-types'
import { appendPoint, normalizeHistory, pointFromState } from './points'
import { dayBounds } from './time'
import type { TrackPoint } from './types'

interface Opts { maxAccuracy?: number }
type Result = Record<string, TrackPoint[]>

interface Entry {
  dayKey: string
  ids: Set<string>
  promise: Promise<Result>
  /** Set once the promise resolved; the live source of truth afterwards. */
  value?: Result
}

export class DayHistory {
  private readonly cache = new Map<string, Entry>()

  constructor(private readonly callWS: HomeAssistant['callWS']) {}

  load(dayKey: string, tz: string, entityIds: string[], nowMs: number, opts?: Opts): Promise<Result> {
    const key = `${dayKey}|${[...entityIds].sort().join(',')}`
    const cached = this.cache.get(key)
    if (cached) return cached.promise.then(() => cached.value as Result)

    const { start, end } = dayBounds(dayKey, tz)
    const entry: Entry = {
      dayKey,
      ids: new Set(entityIds),
      promise: this.callWS<HistoryResponse>({
        type: 'history/history_during_period',
        start_time: new Date(start).toISOString(),
        end_time: new Date(Math.min(end, nowMs)).toISOString(),
        entity_ids: entityIds,
        minimal_response: false,
        no_attributes: false,
        significant_changes_only: false,
      }).then(resp => {
        const out: Result = {}
        for (const id of entityIds) out[id] = normalizeHistory(resp?.[id] ?? [], start, end, opts)
        entry.value = out
        return out
      }),
    }
    this.cache.set(key, entry)
    entry.promise.catch(() => {
      if (this.cache.get(key) === entry) this.cache.delete(key)
    })
    return entry.promise
  }

  /** Drops every cache entry of the day, so the next load queries again. */
  invalidate(dayKey: string): void {
    for (const [key, entry] of this.cache) if (entry.dayKey === dayKey) this.cache.delete(key)
  }

  /** The loaded record for the day (the live source of truth), if any; no query. */
  peek(dayKey: string, entityIds: string[]): Result | undefined {
    return this.cache.get(`${dayKey}|${[...entityIds].sort().join(',')}`)?.value
  }

  applyLive(
    dayKey: string, entityId: string,
    state: { state: string; attributes: Record<string, unknown>; last_updated: string }, opts?: Opts,
  ): boolean {
    const p = pointFromState(state, opts)
    if (!p) return false
    let changed = false
    for (const entry of this.cache.values()) {
      if (entry.dayKey !== dayKey || !entry.value || !entry.ids.has(entityId)) continue
      const old = entry.value[entityId] ?? []
      const next = appendPoint(old, p)
      const a = old[old.length - 1]
      const b = next[next.length - 1]
      if (next.length !== old.length || a?.t !== b?.t || a?.lastSeen !== b?.lastSeen) {
        entry.value[entityId] = next
        changed = true
      }
    }
    return changed
  }
}
