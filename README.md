# Map Tracker Card

A Lovelace custom card for Home Assistant that shows where your `device_tracker`
(and `person`) entities have been: a map with one coloured track per device, a
day navigator (previous/next day and a calendar), an hour slider that shows
where each device was at any moment of the day, a colour legend that doubles
as a filter, and marks under the slider at every minute with a recorded
position.

Today is live: new positions are appended to today's track as they arrive,
and the markers follow the devices. Pick an earlier hour with the slider and
each marker moves to where that device was at that time. Hovering a track
on the map shows the name of its device.

## Screenshots

![Map Tracker Card, light theme](https://raw.githubusercontent.com/fapgomes/ha-maptracker-card/main/images/card-light.png)

![Map Tracker Card, dark theme](https://raw.githubusercontent.com/fapgomes/ha-maptracker-card/main/images/card-dark.png)

The screenshots use made-up tracks in Lisbon.

## Requirements

- Home Assistant **2026.8** or later.
- One or more `device_tracker` or `person` entities with GPS coordinates
  (for example the Companion App, or a vehicle integration).
- The `recorder` (enabled by default) — the tracks are built from the
  entities' recorded history.

## Installation — HACS

Until the card is in the HACS default list, add it as a custom repository.
The badge below opens it in your own Home Assistant in one click:

[![Open your Home Assistant instance and open a repository inside the Home Assistant Community Store.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=fapgomes&repository=ha-maptracker-card&category=plugin)

Or by hand:

1. In HACS, open the three-dot menu → **Custom repositories**.
2. Add `https://github.com/fapgomes/ha-maptracker-card` with category
   **Dashboard** (plugin).
3. Search for **Map Tracker Card** and download it.

> **A tagged release is required.** `dist/` is not committed, so HACS
> installs the `maptracker-card.js` asset of a tagged release (`vX.Y.Z`),
> not an arbitrary commit or branch.

## Installation — manual

1. Download `maptracker-card.js` from a
   [tagged release](https://github.com/fapgomes/ha-maptracker-card/releases)
   (or build it yourself — see [Development](#development)).
2. Copy it to `config/www/maptracker-card/maptracker-card.js`. The `www`
   folder is served as `/local/`; create it if it does not exist yet and
   restart Home Assistant once so the folder is picked up.
3. Go to **Settings → Dashboards → three-dot menu → Resources** and add a
   new resource:
   - URL: `/local/maptracker-card/maptracker-card.js`
   - Resource type: **JavaScript module**

## Configuration

Minimal configuration (the card discovers the trackers by itself):

```yaml
type: custom:maptracker-card
```

Full example:

```yaml
type: custom:maptracker-card
title: Location
entities:
  - device_tracker.phone
  - entity: device_tracker.car_location
    name: Car
    color: "#e53935"
max_days: 365
height: 450
zoom: 14
stale_after: 30
max_accuracy: 200
show_dots: false
show_legend: true
tile_url: https://tile.openstreetmap.org/{z}/{x}/{y}.png
language: en
```

The card also has a visual editor (title, entities, `max_days`, `height`, `zoom`,
`stale_after`, `max_accuracy`, `show_dots` and `show_legend`); `tile_url`, `language` and the
per-entity `name` and `color` are set in YAML.

### Options

| Option         | Type    | Default       | Description |
| -------------- | ------- | ------------- | ----------- |
| `entities`     | list    | auto-discover | `device_tracker` or `person` entities, as plain ids or as `entity` / `name` / `color` objects. When omitted or empty, every `device_tracker` whose `source_type` is `gps` is used; the visual editor then lists those trackers, so removing one turns the list into an explicit one. The order of the list is the order of the filter and the legend, and it can be changed by dragging the entities in the visual editor (which also turns the list into an explicit one). Entities without a `color` take theirs from the palette by position, so reordering them changes their colours. |
| `title`        | string  | none          | Card header. |
| `max_days`     | number  | `365`         | How far back the day navigator (arrows and calendar) can go. |
| `height`       | number  | `450`         | Map height, in pixels. |
| `zoom`         | number  | unset         | Initial zoom, centred on home. Unset fits the map to the day's tracks. Choosing a single device still zooms to its track. |
| `stale_after`  | number  | `30`          | Minutes without a new position after which a marker is shown as stale. |
| `max_accuracy` | number  | unset         | Maximum `gps_accuracy`, in metres; positions with worse accuracy are discarded. Unset means no filter. |
| `show_dots`    | boolean | `false`       | Draw a dot at every recorded position along the track. Hovering or tapping a dot shows when the device was there. |
| `show_legend`  | boolean | `true`        | Show a row with each device's colour and name; clicking a name filters the map to that device (click again for all). |
| `tile_url`     | string  | OSM tiles     | Tile URL template (`{z}/{x}/{y}`) to use instead of the default OpenStreetMap layer (shown inverted in dark mode). |
| `language`     | string  | HA language   | `en`, `fr` or `pt`; falls back to the Home Assistant language, then English. |

Per-entity options (when an entry in `entities` is an object):

| Option   | Type   | Default                  | Description |
| -------- | ------ | ------------------------ | ----------- |
| `entity` | string | required                 | The entity id. |
| `name`   | string | the entity's friendly name | Label shown on the marker and in the filter. |
| `color`  | string | from a built-in palette  | Colour of the track and the marker. |

## Notes and limitations

- **History is limited by the recorder.** The tracks come from the recorder,
  which keeps `purge_keep_days` days (10 by default). The card cannot know that
  limit, so `max_days` only bounds the navigation; days beyond what the
  recorder keeps show the empty message ("No locations on this day (history may have been purged)").
  To browse further back, see [Keeping more history](#keeping-more-history).
- **Trackers that rarely report** (for example SmartThings Find) produce
  jumpy tracks, because there are few positions to join. Their stale
  markers are semi-transparent and show "last location at HH:MM".
- **Do not list a `person` and its own tracker together.** The same track is
  drawn twice. Automatic discovery only includes `device_tracker`
  entities, so it never does this; it can only happen with an explicit list.

## Keeping more history

With the default recorder settings the card can only go back 10 days. It is
worth keeping the location history longer, but raising `purge_keep_days` for
every entity makes the database grow a lot. A good compromise is to keep a long
history for everything and then purge, every day, all the entities that the
card does not need.

1. Raise the retention in `configuration.yaml` (365 days in this example):

   ```yaml
   recorder:
     purge_keep_days: 365
   ```

2. Add an automation that keeps only 10 days for everything except the
   `person` entities and the `device_tracker` entities with GPS
   (`source_type: gps`):

   ```yaml
   alias: Recorder - purge non-location entities
   triggers:
     - trigger: time
       at: "04:30:00"
   actions:
     - action: recorder.purge_entities
       data:
         keep_days: 10
         entity_id: >
           {{ (states
                 | rejectattr('domain', 'in', ['person', 'device_tracker'])
                 | map(attribute='entity_id') | list)
              + (states.device_tracker
                 | rejectattr('attributes.source_type', 'eq', 'gps')
                 | map(attribute='entity_id') | list) }}
   mode: single
   ```

   The template lists every entity that currently exists, so entities that were
   removed from Home Assistant are only purged by the recorder's own
   `purge_keep_days`. Long-term statistics are not affected by either purge.

After the change, the history builds up from that day on: days that were
already purged do not come back. The card's `max_days` (365 by default) should
match the new retention.

## Development

```bash
npm install
npm run build
npm test
npm run typecheck
```

The bundle is written to `dist/maptracker-card.js`.

## Support the project

If this project is useful to you, consider buying me a coffee to help keep it going:

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-fapgomes-FFDD00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/fapgomes)

## License

See [LICENSE](LICENSE).
