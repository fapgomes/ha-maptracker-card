import { describe, expect, it } from 'vitest'
import {
  addDays, canGoBack, canGoForward, dayBounds, dayKeyOf, daysBetween,
  formatDay, formatTime, resolveTimeZone, sliderMax,
} from '../src/time'

const LX = 'Europe/Lisbon'

describe('dayBounds', () => {
  it('winter day in Lisbon matches UTC', () => {
    const b = dayBounds('2026-11-20', LX)
    expect(b.start).toBe(Date.UTC(2026, 10, 20, 0, 0))
    expect(b.end).toBe(Date.UTC(2026, 10, 21, 0, 0))
  })
  it('summer day in Lisbon starts at 23:00 UTC the day before', () => {
    expect(dayBounds('2026-07-20', LX).start).toBe(Date.UTC(2026, 6, 19, 23, 0))
  })
  it('handles DST changes', () => {
    const spring = dayBounds('2026-03-29', LX)
    expect(spring.end - spring.start).toBe(23 * 3600e3)
    const autumn = dayBounds('2026-10-25', LX)
    expect(autumn.end - autumn.start).toBe(25 * 3600e3)
  })
  it('works for a zone behind UTC', () => {
    expect(dayBounds('2026-11-20', 'America/New_York').start).toBe(Date.UTC(2026, 10, 20, 5, 0))
  })
})

describe('sliderMax', () => {
  it('counts the 25 h day', () => {
    expect(sliderMax('2026-10-25', LX, Date.UTC(2026, 11, 1))).toBe(1499)
  })
  it('counts minutes until now for today', () => {
    expect(sliderMax('2026-11-20', LX, Date.UTC(2026, 10, 20, 14, 35, 30))).toBe(14 * 60 + 35)
  })
})

describe('dayKeyOf', () => {
  it('uses the given zone, not the browser one', () => {
    const t = Date.UTC(2026, 10, 20, 23, 30)
    expect(dayKeyOf(t, 'America/New_York')).toBe('2026-11-20')
    expect(dayKeyOf(t, LX)).toBe('2026-11-20')
    expect(dayKeyOf(Date.UTC(2026, 10, 21, 0, 30), LX)).toBe('2026-11-21')
  })
})

describe('day arithmetic', () => {
  it('addDays crosses month and year', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01')
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31')
  })
  it('daysBetween', () => {
    expect(daysBetween('2025-11-28', '2026-11-28')).toBe(365)
  })
  it('canGoBack / canGoForward', () => {
    expect(canGoBack('2025-11-28', '2026-11-28', 365)).toBe(false)
    expect(canGoBack('2025-11-29', '2026-11-28', 365)).toBe(true)
    expect(canGoForward('2026-11-28', '2026-11-28')).toBe(false)
    expect(canGoForward('2026-11-27', '2026-11-28')).toBe(true)
  })
})

describe('resolveTimeZone', () => {
  const config = { time_zone: LX, latitude: 0, longitude: 0 }
  it('uses the server zone', () => {
    expect(resolveTimeZone({ locale: { language: 'pt', time_zone: 'server' }, config })).toBe(LX)
  })
  it('uses the browser zone for local', () => {
    expect(resolveTimeZone({ locale: { language: 'pt', time_zone: 'local' }, config }))
      .toBe(Intl.DateTimeFormat().resolvedOptions().timeZone)
  })
})

describe('formatting', () => {
  it('formatTime', () => {
    expect(formatTime(Date.UTC(2026, 10, 20, 14, 35), LX, 'pt')).toBe('14:35')
  })
  it('formatDay', () => {
    expect(formatDay('2026-11-20', LX, 'pt')).toContain('20/11/2026')
    expect(formatDay('2026-11-20', LX, 'fr')).toContain('20/11/2026')
  })
})
