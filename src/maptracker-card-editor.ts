import { LitElement, nothing, html } from 'lit'
import { displayedEntities, mergeEntities } from './editor-logic'
import { discoverTrackers } from './entities'
import type { HomeAssistant } from './ha-types'
import { createTranslator, pickLanguage, type TranslateFn } from './localize'
import type { MapTrackerCardConfig } from './types'

export { mergeEntities } from './editor-logic'

const OPTIONAL_NUMBERS = ['max_days', 'height', 'zoom', 'stale_after', 'max_accuracy'] as const

export class MapTrackerCardEditor extends LitElement {
  static override properties = {
    hass: { attribute: false },
    _config: { state: true },
  }

  hass?: HomeAssistant
  _config?: MapTrackerCardConfig

  setConfig(config: MapTrackerCardConfig): void {
    this._config = { ...config }
  }

  private schema() {
    return [
      { name: 'title', selector: { text: {} } },
      {
        name: 'entities',
        selector: { entity: { multiple: true, reorder: true, filter: [{ domain: 'device_tracker' }, { domain: 'person' }] } },
      },
      { name: 'max_days', selector: { number: { min: 1, max: 3650, mode: 'box' } } },
      { name: 'height', selector: { number: { min: 200, max: 1200, unit_of_measurement: 'px', mode: 'box' } } },
      { name: 'zoom', selector: { number: { min: 1, max: 19, mode: 'box' } } },
      { name: 'stale_after', selector: { number: { min: 1, max: 1440, unit_of_measurement: 'min', mode: 'box' } } },
      { name: 'max_accuracy', selector: { number: { min: 1, max: 10000, unit_of_measurement: 'm', mode: 'box' } } },
      { name: 'show_dots', selector: { boolean: {} } },
      { name: 'show_legend', selector: { boolean: {} } },
    ]
  }

  private discovered(): string[] {
    return this.hass ? discoverTrackers(this.hass) : []
  }

  private computeLabel = (t: TranslateFn) => (s: { name: string }): string => {
    const key = `editor.${s.name}`
    const label = t(key)
    return label === key ? s.name : label
  }

  private valueChanged(e: CustomEvent<{ value: Record<string, unknown> }>): void {
    const raw: Record<string, unknown> = { ...e.detail.value }
    const selected = Array.isArray(raw.entities) ? (raw.entities as string[]) : []
    const merged = mergeEntities(this._config?.entities, selected, this.discovered())
    if (merged === undefined) delete raw.entities
    else raw.entities = merged
    for (const key of OPTIONAL_NUMBERS) {
      const v = raw[key]
      if (v === undefined || v === null || v === '' || (typeof v === 'number' && Number.isNaN(v))) delete raw[key]
    }
    const config = { ...raw, type: 'custom:maptracker-card' } as MapTrackerCardConfig
    this._config = config
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config }, bubbles: true, composed: true }))
  }

  override render() {
    if (!this._config || !this.hass) return nothing
    const t = createTranslator(pickLanguage(this._config.language, this.hass.locale?.language))
    const data = { ...this._config, entities: displayedEntities(this._config.entities, this.discovered()) }
    return html`<ha-form
      .hass=${this.hass}
      .data=${data}
      .schema=${this.schema()}
      .computeLabel=${this.computeLabel(t)}
      @value-changed=${this.valueChanged}
    ></ha-form>`
  }
}

if (!customElements.get('maptracker-card-editor')) customElements.define('maptracker-card-editor', MapTrackerCardEditor)

declare global {
  interface HTMLElementTagNameMap { 'maptracker-card-editor': MapTrackerCardEditor }
}
