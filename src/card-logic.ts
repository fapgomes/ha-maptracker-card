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
