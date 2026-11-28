export interface EntityConfig { entity: string; name?: string; color?: string }

export interface MapTrackerCardConfig {
  type: string
  title?: string
  entities?: Array<string | EntityConfig>
  max_days?: number
  height?: number
  zoom?: number
  stale_after?: number
  max_accuracy?: number
  show_dots?: boolean
  show_legend?: boolean
  tile_url?: string
  language?: string
}

/**
 * t = ms epoch of the first time at this position; lastSeen = ms epoch of the
 * last report with these coordinates; accuracy in metres; zone = HA state
 * when it is not 'not_home'.
 */
export interface TrackPoint { t: number; lastSeen: number; lat: number; lon: number; accuracy?: number; zone?: string }

export interface ResolvedEntity { entity_id: string; name: string; color: string; picture?: string; initials: string }
