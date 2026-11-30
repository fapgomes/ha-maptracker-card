import type { HistoryState } from './ha-types'
import type { TrackPoint } from './types'

interface Opts { maxAccuracy?: number }

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Validates one state per rules 1, 2, 3 and 7; returns the point plus the raw location_time. */
function build(
  s: string, a: Record<string, unknown> | undefined, fallbackT: number, opts?: Opts,
): { p: TrackPoint; locTime?: number } | undefined {
  if (!a) return undefined
  const { latitude: lat, longitude: lon } = a
  if (!isNum(lat) || !isNum(lon)) return undefined
  const lt = typeof a.location_time === 'string' ? Date.parse(a.location_time) : NaN
  const locTime = Number.isNaN(lt) ? undefined : lt
  const acc = a.gps_accuracy
  if (opts?.maxAccuracy !== undefined && isNum(acc) && acc > opts.maxAccuracy) return undefined
  const t = locTime ?? fallbackT
  const p: TrackPoint = { t, lastSeen: t, lat, lon }
  if (isNum(acc)) p.accuracy = acc
  if (s !== 'not_home') p.zone = s
  return { p, locTime }
}

export function normalizeHistory(
  states: HistoryState[], dayStart: number, dayEnd: number, opts?: Opts,
): TrackPoint[] {
  let inherited: TrackPoint | undefined
  const inDay: TrackPoint[] = []
  for (const st of states) {
    const r = build(st.s, st.a, st.lu * 1000, opts)
    if (!r) continue
    if (st.lu * 1000 <= dayStart) {
      // Only the latest state before the day is inherited.
      inherited = {
        ...r.p,
        t: dayStart,
        lastSeen: r.locTime !== undefined && r.locTime < dayStart ? r.locTime : dayStart,
      }
    } else if (r.p.t >= dayStart && r.p.t < dayEnd) {
      inDay.push(r.p)
    }
  }
  const all = inherited ? [inherited, ...inDay] : inDay
  all.sort((x, y) => x.t - y.t) // stable
  const out: TrackPoint[] = []
  for (const p of all) {
    const last = out[out.length - 1]
    if (last && last.lat === p.lat && last.lon === p.lon) {
      last.lastSeen = p.lastSeen
    } else {
      out.push({ ...p })
    }
  }
  return out
}

export function pointFromState(
  s: { state: string; attributes: Record<string, unknown>; last_updated: string }, opts?: Opts,
): TrackPoint | undefined {
  return build(s.state, s.attributes, Date.parse(s.last_updated), opts)?.p
}

export function appendPoint(points: TrackPoint[], p: TrackPoint): TrackPoint[] {
  const last = points[points.length - 1]
  if (!last) return [p]
  if (p.t < last.t) return points.slice()
  if (last.lat === p.lat && last.lon === p.lon) {
    return [...points.slice(0, -1), { ...last, lastSeen: Math.max(last.lastSeen, p.lastSeen) }]
  }
  return [...points, p]
}

export function positionAt(points: TrackPoint[], t: number): TrackPoint | undefined {
  let found: TrackPoint | undefined
  for (const p of points) {
    if (p.t <= t) found = p
    else break
  }
  return found
}

export function splitAt(points: TrackPoint[], t: number): { past: TrackPoint[]; future: TrackPoint[] } {
  const n = points.filter((p) => p.t <= t).length
  return { past: points.slice(0, n), future: points.slice(Math.max(n - 1, 0)) }
}

export function isStale(p: TrackPoint, t: number, staleAfterMin: number): boolean {
  return t - p.lastSeen > staleAfterMin * 60000
}

/** When the device was at p: its arrival time, or "arrival – last report" if it stayed. */
export function timeSpan(p: TrackPoint, formatTime: (ms: number) => string): string {
  const from = formatTime(p.t)
  if (p.lastSeen <= p.t) return from
  const to = formatTime(p.lastSeen)
  return to === from ? from : `${from} – ${to}`
}
