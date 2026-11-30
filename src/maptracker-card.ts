import { LitElement, css, html, nothing, svg } from 'lit'
import { emptyDayMessage, initialSliderValue, legendToggle, sliderTime, timelineMarks, useHomeView, visibleEntities } from './card-logic'
import { resolveEntities } from './entities'
import { DayHistory } from './history'
import type { HomeAssistant } from './ha-types'
import { createTranslator, pickLanguage, type TranslateFn } from './localize'
import { MapView, type MapTrack } from './map-view'
import { addDays, canGoBack, canGoForward, dayBounds, dayKeyOf, formatDay, formatTime, resolveTimeZone, sliderMax } from './time'
import type { MapTrackerCardConfig, ResolvedEntity, TrackPoint } from './types'

export const CARD_VERSION = '0.4.2'

const DEFAULTS = { max_days: 365, stale_after: 30, height: 450, show_dots: false, show_legend: true }
const NO_POINTS: TrackPoint[] = []

const cardSizeOf = (height: number): number => Math.ceil((height + 110) / 50)

export class MapTrackerCard extends LitElement {
  static override properties = {
    _config: { state: true },
    _dayKey: { state: true },
    _minute: { state: true },
    _filter: { state: true },
    _points: { state: true },
    _loading: { state: true },
    _error: { state: true },
    _entities: { state: true },
    _lang: { state: true },
  }

  static async getConfigElement() {
    await import('./maptracker-card-editor')
    return document.createElement('maptracker-card-editor')
  }

  static getStubConfig(): Partial<MapTrackerCardConfig> {
    return { type: 'custom:maptracker-card' }
  }

  _config?: MapTrackerCardConfig
  _dayKey = ''
  _minute = 0
  _filter: string = 'all'
  _points: Record<string, TrackPoint[]> = {}
  _loading = false
  _error?: string
  _entities: ResolvedEntity[] = []
  _lang = 'en'

  private _hass?: HomeAssistant
  private _tz = 'UTC'
  private _t: TranslateFn = createTranslator('en')
  private _history?: DayHistory
  private _followNow = true
  private _loaded = false
  private _loadToken = 0
  private _seenUpdated = new Map<string, string>()
  private _darkMode = false
  private _mapView?: MapView
  private _resizeObserver?: ResizeObserver
  private _knownToday = ''
  private _connected?: boolean
  private _timer?: ReturnType<typeof setInterval>
  private readonly _onVisibility = (): void => {
    if (document.visibilityState !== 'visible') return
    if (!this._tick()) this._reloadToday()
  }

  setConfig(config: MapTrackerCardConfig): void {
    if (!config || typeof config !== 'object') throw new Error('Invalid configuration')
    if (config.entities !== undefined && !Array.isArray(config.entities)) {
      throw new Error('maptracker-card: "entities" must be a list')
    }
    for (const k of ['max_days', 'height', 'stale_after', 'max_accuracy'] as const) {
      const v = config[k]
      if (v !== undefined && (typeof v !== 'number' || !(v > 0))) {
        throw new Error(`maptracker-card: "${k}" must be a positive number`)
      }
    }
    if (config.zoom !== undefined && (typeof config.zoom !== 'number' || !(config.zoom >= 1 && config.zoom <= 19))) {
      throw new Error('maptracker-card: "zoom" must be a number between 1 and 19')
    }
    this._config = { ...config }
    this._filter = 'all'
    // Entities, language and the first load are (re)initialised with the next hass.
    this._history = undefined
    if (this._hass) this._init(this._hass)
  }

  get hass(): HomeAssistant | undefined { return this._hass }

  set hass(hass: HomeAssistant | undefined) {
    this._hass = hass
    if (!hass || !this._config) return
    if (!this._history) {
      this._init(hass)
      return
    }
    const dark = !!hass.themes?.darkMode
    if (dark !== this._darkMode) {
      this._darkMode = dark
      this._mapView?.setDarkMode(dark)
    }
    const lang = pickLanguage(this._config.language, hass.locale?.language)
    if (lang !== this._lang) {
      this._lang = lang
      this._t = createTranslator(lang)
    }
    const connected = hass.connected
    const reconnected = this._connected === false && connected === true
    this._connected = connected
    if (reconnected) {
      this._reloadToday()
      return
    }
    this._handleLive(hass)
  }

  getCardSize(): number {
    return cardSizeOf(this._config?.height ?? DEFAULTS.height)
  }

  getGridOptions() {
    const height = this._config?.height ?? DEFAULTS.height
    const legend = (this._config?.show_legend ?? DEFAULTS.show_legend) ? 40 : 0
    const lanes = (this._entities?.length ?? 0) * 6
    return { columns: 'full', rows: Math.ceil((height + 110 + legend + lanes) / 56), min_rows: 6 }
  }

  override connectedCallback(): void {
    super.connectedCallback()
    // After a disconnect the map was destroyed: updated() recreates it.
    if (this.hasUpdated) this.requestUpdate()
    this._timer = setInterval(() => this._tick(), 60000)
    document.addEventListener('visibilitychange', this._onVisibility)
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    if (this._timer !== undefined) clearInterval(this._timer)
    this._timer = undefined
    document.removeEventListener('visibilitychange', this._onVisibility)
    this._destroyMap()
  }

  private get _maxDays(): number { return this._config?.max_days ?? DEFAULTS.max_days }

  private _today(): string { return dayKeyOf(Date.now(), this._tz) }

  private _init(hass: HomeAssistant): void {
    const config = this._config as MapTrackerCardConfig
    this._tz = resolveTimeZone(hass)
    this._lang = pickLanguage(config.language, hass.locale?.language)
    this._t = createTranslator(this._lang)
    this._darkMode = !!hass.themes?.darkMode
    this._entities = resolveEntities(config, hass)
    this._history = new DayHistory(hass.callWS.bind(hass))
    this._seenUpdated.clear()
    for (const e of this._entities) {
      const s = hass.states[e.entity_id]
      if (s) this._seenUpdated.set(e.entity_id, s.last_updated)
    }
    this._dayKey = this._today()
    this._knownToday = this._dayKey
    this._connected = hass.connected
    this._minute = initialSliderValue(this._dayKey, this._tz, Date.now())
    this._followNow = true
    this._mapView?.setDarkMode(this._darkMode)
    this._loadDay()
  }

  private _visible(): ResolvedEntity[] {
    return visibleEntities(this._entities, this._filter)
  }

  private _tracks(): MapTrack[] {
    return this._visible().map(entity => ({ entity, points: this._points[entity.entity_id] ?? NO_POINTS }))
  }

  private _loadDay(): void {
    const history = this._history
    if (!history) return
    const token = ++this._loadToken
    const dayKey = this._dayKey
    this._loaded = false
    this._loading = true
    this._error = undefined
    this._points = {}
    this._applyMap(true)
    if (this._entities.length === 0) {
      this._loading = false
      return
    }
    history
      .load(dayKey, this._tz, this._entities.map(e => e.entity_id), Date.now(), {
        maxAccuracy: this._config?.max_accuracy,
      })
      .then(points => {
        if (token !== this._loadToken) return
        this._points = points
        if (dayKey === this._today()) this._replayStates(history, dayKey, points)
        this._loading = false
        this._loaded = true
        this._applyMap(true)
      })
      .catch((err: unknown) => {
        if (token !== this._loadToken) return
        this._loading = false
        this._error = err instanceof Error ? err.message : String((err as { message?: string })?.message ?? err)
      })
  }

  /** Feeds the current states into today's fresh history (duplicates and older points are ignored). */
  private _replayStates(history: DayHistory, dayKey: string, loaded: Record<string, TrackPoint[]>): void {
    const hass = this._hass
    if (!hass) return
    const ids = this._entities.map(e => e.entity_id)
    for (const e of this._entities) {
      const s = hass.states[e.entity_id]
      if (!s) continue
      this._seenUpdated.set(e.entity_id, s.last_updated)
      history.applyLive(dayKey, e.entity_id, s, { maxAccuracy: this._config?.max_accuracy })
    }
    this._points = { ...(history.peek(dayKey, ids) ?? loaded) }
  }

  /** Drops today's cache and reloads it when today is displayed (the slider keeps following if it was). */
  private _reloadToday(): void {
    const history = this._history
    if (!history) return
    const today = this._today()
    history.invalidate(today)
    if (this._dayKey !== today) return
    if (this._followNow) this._minute = sliderMax(this._dayKey, this._tz, Date.now())
    this._loadDay()
  }

  /** Once-a-minute clock: moves "now" and handles midnight. Returns true when it started a load. */
  private _tick(): boolean {
    if (!this._history || !this._dayKey) return false
    const today = this._today()
    if (today !== this._knownToday) {
      const old = this._knownToday
      this._knownToday = today
      // The old today was truncated when loaded: reload it if it is revisited.
      this._history.invalidate(old)
      if (this._dayKey === old && this._followNow) {
        this._dayKey = today
        this._minute = sliderMax(today, this._tz, Date.now())
        this._followNow = true
        this._loadDay()
        return true
      }
    }
    if (this._dayKey === today) {
      if (this._followNow) {
        const m = sliderMax(this._dayKey, this._tz, Date.now())
        if (m !== this._minute) {
          this._minute = m
          this._applyMap(false)
        }
      }
      this.requestUpdate() // the slider's max moves with the clock
    }
    return false
  }

  private _handleLive(hass: HomeAssistant): void {
    const history = this._history
    if (!history) return
    const today = this._today()
    const ids = this._entities.map(e => e.entity_id)
    let changed = false
    for (const e of this._entities) {
      const s = hass.states[e.entity_id]
      if (!s || this._seenUpdated.get(e.entity_id) === s.last_updated) continue
      this._seenUpdated.set(e.entity_id, s.last_updated)
      // Always feed today's cache, even while another day is shown (no-op if not loaded).
      if (history.applyLive(today, e.entity_id, s, { maxAccuracy: this._config?.max_accuracy })) changed = true
    }
    if (!changed || !this._loaded || this._dayKey !== today) return
    const fresh = history.peek(today, ids)
    if (!fresh) return
    if (this._followNow) this._minute = sliderMax(this._dayKey, this._tz, Date.now())
    // Fresh record object; unchanged arrays keep their identity (dot cache).
    this._points = { ...fresh }
    this._applyMap(false)
  }

  private _applyMap(fit: boolean): void {
    const map = this._mapView
    if (!map || !this._config) return
    const tracks = this._tracks()
    const { start } = dayBounds(this._dayKey, this._tz)
    const t = sliderTime(start, this._minute)
    const tr = this._t
    map.setTracks(tracks, t, {
      staleAfter: this._config.stale_after ?? DEFAULTS.stale_after,
      showDots: this._config.show_dots ?? DEFAULTS.show_dots,
      labels: {
        lastSeen: time => tr('marker.last_seen', { time }),
        accuracy: m => tr('marker.accuracy', { m }),
      },
      formatTime: ms => formatTime(ms, this._tz, this._lang),
    })
    if (fit) {
      const zoom = this._config.zoom
      if (typeof zoom === 'number' && useHomeView(zoom, this._filter, this._entities.map(e => e.entity_id))) map.showHome(zoom)
      else map.fitToTracks(tracks)
    }
  }

  private _setDay(dayKey: string): void {
    const today = this._today()
    if ((dayKey === this._dayKey && !this._error) || dayKey > today || !canGoBack(dayKey, today, this._maxDays + 1)) return
    this._dayKey = dayKey
    this._minute = initialSliderValue(dayKey, this._tz, Date.now())
    this._followNow = dayKey === today
    this._loadDay()
  }

  private _onSlider(ev: Event): void {
    this._minute = Number((ev.target as HTMLInputElement).value)
    // Compare with the rendered max, not a fresh clock reading.
    this._followNow = this._dayKey === this._today() && this._minute >= Number((ev.target as HTMLInputElement).max)
    this._applyMap(false)
  }

  private _onFilter(ev: Event): void {
    this._setFilter((ev.target as HTMLSelectElement).value)
  }

  private _setFilter(value: string): void {
    this._filter = value
    this._applyMap(true)
  }

  private _openPicker(): void {
    const input = this.renderRoot.querySelector<HTMLInputElement>('input[type="date"]')
    if (!input) return
    if (typeof input.showPicker === 'function') {
      try { input.showPicker(); return } catch { /* fall through */ }
    }
    input.focus()
    input.click()
  }

  private _onDatePicked(ev: Event): void {
    const v = (ev.target as HTMLInputElement).value
    if (v) this._setDay(v)
  }

  private _destroyMap(): void {
    this._resizeObserver?.disconnect()
    this._resizeObserver = undefined
    this._mapView?.destroy()
    this._mapView = undefined
  }

  private _createMap(container: HTMLElement): void {
    const hass = this._hass as HomeAssistant
    this._mapView = new MapView(container, this.renderRoot as ShadowRoot, {
      darkMode: this._darkMode,
      tileUrl: this._config?.tile_url,
      zoom: this._config?.zoom,
      home: [hass.config.latitude, hass.config.longitude],
    })
    this._resizeObserver = new ResizeObserver(() => this._mapView?.invalidateSize())
    this._resizeObserver.observe(container)
    this._applyMap(this._loaded)
  }

  protected override updated(): void {
    const container = this.renderRoot.querySelector<HTMLElement>('.map')
    if (!container) {
      if (this._mapView) this._destroyMap()
      return
    }
    if (!this._mapView && this._hass && this.isConnected) this._createMap(container)
  }

  protected override render() {
    const config = this._config
    if (!config || !this._hass || !this._dayKey) return html`<ha-card></ha-card>`
    const t = this._t
    const height = config.height ?? DEFAULTS.height
    const today = this._today()
    const max = sliderMax(this._dayKey, this._tz, Date.now())
    const minute = Math.min(this._minute, max)
    const { start } = dayBounds(this._dayKey, this._tz)
    const empty = !this._loading && !this._error && this._entities.length > 0 &&
      emptyDayMessage(this._points, this._visible())
    const dimmed = this._filter !== 'all' && this._entities.some(e => e.entity_id === this._filter)
    return html`
      <ha-card .header=${config.title ?? ''}>
        <div class="bar">
          <button class="nav" aria-label=${t('nav.previous')} title=${t('nav.previous')}
            ?disabled=${!canGoBack(this._dayKey, today, this._maxDays)}
            @click=${() => this._setDay(addDays(this._dayKey, -1))}>◀</button>
          <span class="date-wrap">
            <button class="date" @click=${this._openPicker}>${formatDay(this._dayKey, this._tz, this._lang)}</button>
            <input type="date" tabindex="-1" aria-hidden="true" .value=${this._dayKey}
              min=${addDays(today, -this._maxDays)} max=${today}
              @change=${this._onDatePicked}>
          </span>
          <button class="nav" aria-label=${t('nav.next')} title=${t('nav.next')}
            ?disabled=${!canGoForward(this._dayKey, today)}
            @click=${() => this._setDay(addDays(this._dayKey, 1))}>▶</button>
          <select class="filter" .value=${this._filter} @change=${this._onFilter}>
            <option value="all" ?selected=${this._filter === 'all'}>${t('filter.all')}</option>
            ${this._entities.map(e => html`<option value=${e.entity_id} ?selected=${this._filter === e.entity_id}>${e.name}</option>`)}
          </select>
        </div>
        ${(config.show_legend ?? DEFAULTS.show_legend) && this._entities.length > 0
          ? html`<div class="legend">
            ${this._entities.map(e => html`<button class="chip ${dimmed && this._filter !== e.entity_id ? 'dim' : ''}"
              aria-pressed=${this._filter === e.entity_id ? 'true' : 'false'}
              @click=${() => this._setFilter(legendToggle(this._filter, e.entity_id))}>
              <span class="dot" style="background:${e.color}"></span>${e.name}</button>`)}
          </div>`
          : nothing}
        ${this._entities.length === 0
          ? html`<div class="message" style="height:${height}px">${t('no_entities')}</div>`
          : html`
            <div class="map-wrap" style="height:${height}px">
              <div class="map" style="height:${height}px"></div>
              ${this._loading ? html`<div class="overlay">${t('loading')}</div>` : nothing}
              ${this._error ? html`<div class="overlay">${t('error', { error: this._error })}</div>` : nothing}
              ${empty ? html`<div class="overlay">${t('empty')}</div>` : nothing}
            </div>
            <div class="slider">
              <input type="range" min="0" max=${max} step="1" .value=${String(minute)}
                aria-label=${formatTime(start + minute * 60000, this._tz, this._lang)}
                @input=${this._onSlider}>
              <div class="lanes" aria-hidden="true">
                ${this._visible().map(e => {
                  const d = timelineMarks(this._points[e.entity_id] ?? NO_POINTS, start, max)
                    .map(f => `M${+(f * 1000).toFixed(3)} 0V1`).join('')
                  return html`<svg class="lane" viewBox="0 0 1000 1" preserveAspectRatio="none">${svg`<path d=${d} stroke=${e.color} stroke-width="2" vector-effect="non-scaling-stroke" fill="none"></path>`}</svg>`
                })}
              </div>
              <div class="time">${formatTime(start + minute * 60000, this._tz, this._lang)}</div>
            </div>`}
      </ha-card>`
  }

  static override styles = css`
    :host { display: block; }
    ha-card { overflow: hidden; background: var(--card-background-color); }
    .bar { display: flex; align-items: center; gap: 8px; padding: 8px 12px; flex-wrap: wrap; }
    .bar button {
      font: inherit; color: var(--primary-text-color); background: none; cursor: pointer;
      border: 1px solid var(--divider-color); border-radius: 8px; padding: 4px 10px;
    }
    .bar button:disabled { opacity: 0.4; cursor: default; }
    .bar button:not(:disabled):hover { border-color: var(--primary-color); color: var(--primary-color); }
    .legend { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 12px 8px; }
    .chip {
      display: inline-flex; align-items: center; gap: 6px; font: inherit; color: var(--primary-text-color);
      background: none; cursor: pointer; border: 1px solid var(--divider-color); border-radius: 8px; padding: 2px 10px;
    }
    .chip[aria-pressed='true'] { border-color: var(--primary-color); color: var(--primary-color); }
    .chip.dim { opacity: 0.45; }
    .dot { width: 10px; height: 10px; border-radius: 50%; flex: none; }
    .date-wrap { position: relative; display: inline-block; }
    .date-wrap input {
      position: absolute; left: 0; bottom: 0; width: 100%; height: 0; opacity: 0; pointer-events: none; border: 0; padding: 0;
    }
    .filter {
      margin-left: auto; font: inherit; color: var(--primary-text-color); background: var(--card-background-color);
      border: 1px solid var(--divider-color); border-radius: 8px; padding: 4px 8px; max-width: 50%;
    }
    .map-wrap { position: relative; }
    .map { width: 100%; z-index: 0; }
    .overlay {
      position: absolute; left: 50%; top: 12px; transform: translateX(-50%); z-index: 1000;
      background: var(--card-background-color); color: var(--secondary-text-color);
      border: 1px solid var(--divider-color); border-radius: 8px; padding: 6px 12px;
      font-size: 0.9em; max-width: 90%; text-align: center; pointer-events: none;
    }
    .message {
      display: flex; align-items: center; justify-content: center; padding: 0 16px;
      color: var(--secondary-text-color); text-align: center;
    }
    .slider { padding: 8px 16px 12px; }
    .slider input { width: 100%; accent-color: var(--primary-color); }
    .lanes { margin: 2px 8px 0; display: flex; flex-direction: column; gap: 2px; }
    .lane { display: block; width: 100%; height: 4px; }
    .time { text-align: center; color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
  `
}

if (!customElements.get('maptracker-card')) customElements.define('maptracker-card', MapTrackerCard)

const customCards = ((window as unknown as { customCards?: Record<string, unknown>[] }).customCards ||= [])
if (!customCards.some(c => c['type'] === 'maptracker-card')) customCards.push({
  type: 'maptracker-card',
  name: 'Map Tracker Card',
  description: 'Browse the location history of device trackers by day and hour',
  preview: false,
})
