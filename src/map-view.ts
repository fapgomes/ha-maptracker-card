import * as L from 'leaflet/dist/leaflet-src.esm.js'
import leafletCss from './leaflet-css'
import { isStale, positionAt, splitAt, timeSpan } from './points'
import type { ResolvedEntity, TrackPoint } from './types'

const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
// CARTO basemaps now answer every keyless request with an "API KEY REQUIRED"
// tile, so the default is the standard OpenStreetMap layer. It has no dark
// variant: dark mode inverts it with a CSS filter instead.
const OSM_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const DARK_FILTER = 'invert(1) hue-rotate(180deg) brightness(0.95) contrast(0.9)'

const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

// Colours and picture URLs come from config/entity data: keep them out of attribute breakouts.
const safeAttr = (s: string): string => escapeHtml(s)

export interface MapTrack { entity: ResolvedEntity; points: TrackPoint[] }

export interface SetTracksOpts {
  staleAfter: number
  showDots: boolean
  labels: { lastSeen: (time: string) => string; accuracy: (m: number) => string }
  formatTime: (ms: number) => string
}

interface Layers {
  past: L.Polyline
  future: L.Polyline
  dots: L.LayerGroup
  marker?: L.Marker
  picture?: string
  initials?: string
  color?: string
  dotsKey?: { points: TrackPoint[]; show: boolean; color: string }
  lineColor?: string
  lineName?: string
  formatTime?: (ms: number) => string
}

const PAST_WEIGHT = 4
const FUTURE_WEIGHT = 3
const DOT_RADIUS = 3

export class MapView {
  private map: L.Map
  private tiles: L.TileLayer
  private readonly customTiles: boolean
  private layers = new Map<string, Layers>()
  private readonly homeLL: L.LatLngTuple

  constructor(
    container: HTMLElement,
    shadowRoot: ShadowRoot,
    opts: { darkMode: boolean; tileUrl?: string; home: [number, number]; zoom?: number },
  ) {
    if (!shadowRoot.querySelector('style[data-leaflet-css]')) {
      const style = document.createElement('style')
      style.setAttribute('data-leaflet-css', '')
      style.textContent = leafletCss
      shadowRoot.appendChild(style)
    }
    this.homeLL = opts.home
    this.map = L.map(container, { center: opts.home, zoom: opts.zoom ?? 13, zoomControl: true })
    this.customTiles = !!opts.tileUrl
    this.tiles = L.tileLayer(opts.tileUrl ?? OSM_URL, {
      attribution: ATTRIBUTION,
      maxZoom: 19,
      // Home Assistant serves its pages with "Referrer-Policy: no-referrer",
      // and OSM's tile servers block requests without a Referer. Send only
      // the origin, and only to the default OSM layer.
      ...(this.customTiles ? {} : { referrerPolicy: 'strict-origin-when-cross-origin' }),
    }).addTo(this.map)
    this.setDarkMode(opts.darkMode)
  }

  setDarkMode(dark: boolean): void {
    if (this.customTiles) return
    const el = this.tiles.getContainer()
    if (el) el.style.filter = dark ? DARK_FILTER : ''
  }

  setTracks(tracks: MapTrack[], t: number, opts: SetTracksOpts): void {
    const seen = new Set<string>()
    for (const { entity, points } of tracks) {
      seen.add(entity.entity_id)
      let l = this.layers.get(entity.entity_id)
      if (!l) {
        l = {
          past: L.polyline([], { opacity: 0.9, weight: PAST_WEIGHT }).addTo(this.map),
          future: L.polyline([], { opacity: 0.25, weight: FUTURE_WEIGHT, dashArray: '4 6' }).addTo(this.map),
          dots: L.layerGroup().addTo(this.map),
        }
        // Hovering a track names its device and thickens the line.
        for (const [line, weight] of [[l.past, PAST_WEIGHT], [l.future, FUTURE_WEIGHT]] as const) {
          line.bindTooltip('', { sticky: true, direction: 'top', offset: [0, -8] })
          line.on('mouseover', () => line.setStyle({ weight: weight + 3 }))
          line.on('mouseout', () => line.setStyle({ weight }))
        }
        this.layers.set(entity.entity_id, l)
      }
      const { past, future } = splitAt(points, t)
      const toLL = (p: TrackPoint): L.LatLngTuple => [p.lat, p.lon]
      l.past.setLatLngs(past.map(toLL))
      l.future.setLatLngs(future.map(toLL))
      if (l.lineColor !== entity.color) {
        l.past.setStyle({ color: entity.color })
        l.future.setStyle({ color: entity.color })
        l.lineColor = entity.color
      }
      if (l.lineName !== entity.name) {
        l.past.setTooltipContent(escapeHtml(entity.name))
        l.future.setTooltipContent(escapeHtml(entity.name))
        l.lineName = entity.name
      }

      // Dots depend only on the track, not on t: rebuild only when it changes.
      // Their tooltips read the name and the time format when they open.
      l.formatTime = opts.formatTime
      const layers = l
      const k = l.dotsKey
      if (!k || k.points !== points || k.show !== opts.showDots || k.color !== entity.color) {
        l.dots.clearLayers()
        if (opts.showDots) {
          for (const p of points) {
            // Hovering (or tapping) a dot tells when the device was there.
            const dot = L.circleMarker(toLL(p), {
              radius: DOT_RADIUS, color: entity.color, fillColor: entity.color, fillOpacity: 0.8, weight: 1,
            })
            dot.bindTooltip(
              () => `<strong>${escapeHtml(layers.lineName ?? '')}</strong><br>` +
                escapeHtml(timeSpan(p, layers.formatTime ?? String)),
              { direction: 'top', offset: [0, -6] },
            )
            dot.on('mouseover', () => dot.setRadius(DOT_RADIUS + 2))
            dot.on('mouseout', () => dot.setRadius(DOT_RADIUS))
            dot.addTo(l.dots)
          }
        }
        l.dotsKey = { points, show: opts.showDots, color: entity.color }
      }

      const cur = positionAt(points, t)
      if (!cur) {
        if (l.marker) { l.marker.remove(); l.marker = undefined }
        continue
      }
      const stale = isStale(cur, t, opts.staleAfter)
      if (!l.marker) {
        l.marker = L.marker([cur.lat, cur.lon], { icon: this.icon(entity), opacity: stale ? 0.5 : 1 })
          .bindPopup('')
          .addTo(this.map)
      } else {
        l.marker.setLatLng([cur.lat, cur.lon])
        l.marker.setOpacity(stale ? 0.5 : 1)
      }
      if (l.picture !== entity.picture || l.initials !== entity.initials || l.color !== entity.color) {
        l.marker.setIcon(this.icon(entity))
      }
      l.picture = entity.picture
      l.initials = entity.initials
      l.color = entity.color
      l.marker.setPopupContent(this.popup(entity, cur, stale, opts))
    }

    for (const [id, l] of this.layers) {
      if (seen.has(id)) continue
      l.past.remove()
      l.future.remove()
      l.dots.remove()
      l.marker?.remove()
      this.layers.delete(id)
    }
  }

  showHome(zoom: number): void {
    this.map.setView(this.homeLL, zoom)
  }

  fitToTracks(tracks: Array<{ points: TrackPoint[] }>): void {
    const ll = tracks.flatMap((tr) => tr.points.map((p): L.LatLngTuple => [p.lat, p.lon]))
    if (ll.length === 0) {
      this.map.setView(this.homeLL, 13)
      return
    }
    this.map.fitBounds(L.latLngBounds(ll), { padding: [30, 30], maxZoom: 16 })
  }

  invalidateSize(): void {
    this.map.invalidateSize()
  }

  destroy(): void {
    for (const l of this.layers.values()) {
      l.past.remove()
      l.future.remove()
      l.dots.remove()
      l.marker?.remove()
    }
    this.layers.clear()
    this.map.remove()
  }

  private icon(e: ResolvedEntity): L.DivIcon {
    const inner = e.picture
      ? `<img src="${safeAttr(e.picture)}" alt="" style="width:100%;height:100%;object-fit:cover;display:block">`
      : `<span style="font:600 14px/30px sans-serif;color:#fff">${escapeHtml(e.initials)}</span>`
    const style =
      `width:36px;height:36px;box-sizing:border-box;border-radius:50%;border:3px solid ${safeAttr(e.color)};` +
      `background:${safeAttr(e.color)};overflow:hidden;text-align:center;box-shadow:0 1px 4px rgba(0,0,0,.4)`
    return L.divIcon({
      className: 'mt-marker',
      html: `<div style="${style}">${inner}</div>`,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
      popupAnchor: [0, -18],
    })
  }

  private popup(e: ResolvedEntity, p: TrackPoint, stale: boolean, o: SetTracksOpts): string {
    const lines = [`<strong>${escapeHtml(e.name)}</strong>`]
    lines.push(escapeHtml(stale ? o.labels.lastSeen(o.formatTime(p.lastSeen)) : o.formatTime(p.t)))
    if (p.accuracy !== undefined) lines.push(escapeHtml(o.labels.accuracy(Math.round(p.accuracy))))
    if (p.zone) lines.push(escapeHtml(p.zone))
    return lines.join('<br>')
  }
}
