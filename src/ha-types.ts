export interface HassEntity {
  entity_id: string
  state: string
  attributes: Record<string, unknown> & { unit_of_measurement?: string; entity_picture?: string; friendly_name?: string }
  last_changed: string
  last_updated: string
}

export interface HomeAssistant {
  connected?: boolean
  states: Record<string, HassEntity>
  locale: { language: string; time_zone?: 'local' | 'server' }
  config: { time_zone: string; latitude: number; longitude: number }
  themes?: { darkMode?: boolean }
  language?: string
  callService: (domain: string, service: string, data?: Record<string, unknown>, target?: Record<string, unknown>) => Promise<unknown>
  callWS: <T>(msg: Record<string, unknown>) => Promise<T>
}

/** Entry of the history API; lu/lc are epoch seconds. */
export interface HistoryState { s: string; a?: Record<string, unknown>; lu: number; lc?: number }
export type HistoryResponse = Record<string, HistoryState[]>
