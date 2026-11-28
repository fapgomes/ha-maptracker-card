import { LitElement, html } from 'lit'
import type { HomeAssistant } from './ha-types'
import type { MapTrackerCardConfig } from './types'

export const CARD_VERSION = '0.1.0'

export class MapTrackerCard extends LitElement {
  static override properties = {
    hass: { attribute: false },
    _config: { state: true },
  }

  hass?: HomeAssistant
  _config?: MapTrackerCardConfig

  setConfig(config: MapTrackerCardConfig): void {
    this._config = config
  }

  protected override render() {
    return html`<ha-card .header=${this._config?.title ?? ''}></ha-card>`
  }
}

customElements.define('maptracker-card', MapTrackerCard)

;(window as unknown as { customCards?: unknown[] }).customCards ||= []
;(window as unknown as { customCards: unknown[] }).customCards.push({
  type: 'maptracker-card',
  name: 'Map Tracker Card',
  description: 'Browse the location history of device trackers by day and hour',
  preview: false,
})
