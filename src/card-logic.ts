import { sliderMax } from './time'
import type { ResolvedEntity, TrackPoint } from './types'

/** Entities to show for the filter; an unknown id falls back to all. */
export function visibleEntities(all: ResolvedEntity[], filter: string | 'all'): ResolvedEntity[] {
  if (filter === 'all') return all
  const one = all.filter(e => e.entity_id === filter)
  return one.length ? one : all
}

export function initialSliderValue(dayKey: string, tz: string, nowMs: number): number {
  return sliderMax(dayKey, tz, nowMs)
}

/** True when no visible device has points. */
export function emptyDayMessage(points: Record<string, TrackPoint[]>, visible: ResolvedEntity[]): boolean {
  return visible.every(e => (points[e.entity_id]?.length ?? 0) === 0)
}

/**
 * Instant (epoch ms) a slider minute stands for: the last millisecond of that
 * minute, so a fix received at hh:mm:13 already counts at minute hh:mm. The
 * slider label keeps showing the start of the minute.
 */
export function sliderTime(dayStart: number, minute: number): number {
  return dayStart + (minute + 1) * 60000 - 1
}

/** True when the configured zoom applies: zoom set and the filter does not name a known entity. */
export function useHomeView(zoom: number | undefined, filter: string, entityIds: string[]): boolean {
  return typeof zoom === 'number' && !entityIds.includes(filter)
}

/** New filter value after a legend click: the entity, or 'all' when it is already the filter. */
export function legendToggle(current: string, entityId: string): string {
  return current === entityId ? 'all' : entityId
}

/** Sorted unique slider fractions [0, 1] of the points: minute = floor((t - dayStart) / 60000) clamped to [0, max]; max 0 puts everything at 0. */
export function timelineMarks(points: TrackPoint[], dayStart: number, max: number): number[] {
  const minutes = new Set<number>()
  for (const p of points) {
    minutes.add(Math.min(Math.max(Math.floor((p.t - dayStart) / 60000), 0), Math.max(max, 0)))
  }
  return [...minutes].sort((x, y) => x - y).map(m => (max > 0 ? m / max : 0))
}
