import type { HomeAssistant } from './ha-types'

const DAY_MS = 86400e3

export function resolveTimeZone(hass: Pick<HomeAssistant, 'locale' | 'config'>): string {
  if (hass.locale?.time_zone === 'server') return hass.config.time_zone
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

const partsCache = new Map<string, Intl.DateTimeFormat>()
function partsFormatter(tz: string): Intl.DateTimeFormat {
  let f = partsCache.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    })
    partsCache.set(tz, f)
  }
  return f
}

function zoneParts(ms: number, tz: string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const p of partsFormatter(tz).formatToParts(ms)) {
    if (p.type !== 'literal') out[p.type] = Number(p.value)
  }
  return out
}

/** Offset of tz from UTC (ms) at the given instant. */
function offsetAt(ms: number, tz: string): number {
  const p = zoneParts(ms, tz)
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second)
  return asUtc - Math.floor(ms / 1000) * 1000
}

const pad = (n: number): string => String(n).padStart(2, '0')

export function dayKeyOf(ms: number, tz: string): string {
  const p = zoneParts(ms, tz)
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`
}

function startOfDay(dayKey: string, tz: string): number {
  const [y, m, d] = dayKey.split('-').map(Number)
  const est = Date.UTC(y, m - 1, d)
  const guess = est - offsetAt(est, tz)
  return est - offsetAt(guess, tz)
}

export function dayBounds(dayKey: string, tz: string): { start: number; end: number } {
  return { start: startOfDay(dayKey, tz), end: startOfDay(addDays(dayKey, 1), tz) }
}

export function addDays(dayKey: string, n: number): string {
  const [y, m, d] = dayKey.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

export function daysBetween(fromKey: string, toKey: string): number {
  return Math.round((Date.parse(toKey) - Date.parse(fromKey)) / DAY_MS)
}

export function canGoBack(dayKey: string, todayKey: string, maxDays: number): boolean {
  return daysBetween(dayKey, todayKey) < maxDays
}

export function canGoForward(dayKey: string, todayKey: string): boolean {
  return dayKey < todayKey
}

/** Last slider minute: end of a past day, or now for today (DST-aware). */
export function sliderMax(dayKey: string, tz: string, nowMs: number): number {
  const { start, end } = dayBounds(dayKey, tz)
  if (nowMs >= end) return Math.floor((end - start) / 60000) - 1
  return Math.max(0, Math.floor((nowMs - start) / 60000))
}

export function formatTime(ms: number, tz: string, language: string): string {
  return new Intl.DateTimeFormat(language, {
    timeZone: tz, hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
  }).format(ms)
}

export function formatDay(dayKey: string, tz: string, language: string): string {
  // Noon avoids any day shift around DST changes.
  const ms = startOfDay(dayKey, tz) + 12 * 3600e3
  return new Intl.DateTimeFormat(language, {
    timeZone: tz, weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric',
  }).format(ms)
}
