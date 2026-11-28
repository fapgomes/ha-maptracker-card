import type { HassEntity, HomeAssistant } from '../../src/ha-types'

export interface FakeEntitySpec {
  entity_id: string
  state?: string
  attributes?: Record<string, unknown>
}

export function fakeHass(specs: FakeEntitySpec[], extra: Partial<HomeAssistant> = {}): HomeAssistant {
  const states: Record<string, HassEntity> = {}
  for (const spec of specs) {
    states[spec.entity_id] = {
      entity_id: spec.entity_id,
      state: spec.state ?? 'home',
      attributes: { ...spec.attributes },
      last_changed: '2026-11-28T10:00:00+00:00',
      last_updated: '2026-11-28T10:00:00+00:00',
    }
  }
  return {
    states,
    locale: { language: 'pt' },
    config: { time_zone: 'UTC', latitude: 38.7, longitude: -9.1 },
    callService: async () => undefined,
    callWS: async () => [] as never,
    ...extra,
  }
}
