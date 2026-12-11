# Changelog

Every notable change to this project is recorded here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the project uses [Semantic Versioning](https://semver.org/).

## [0.4.3] — 2026-12-11

### Added

- French translation (`language: fr`, or a Home Assistant set to French).
  The date in the header then follows the French format (`ven. 20/11/2026`)
  instead of the US one.

## [0.4.2] — 2026-11-30

### Added

- With `show_dots` on, hovering or tapping a dot on the map shows the name
  of its device and when it was there: the arrival time, or the arrival and
  last-report times when the device stayed at that position. The dot grows
  slightly on hover.

## [0.4.1] — 2026-11-29

### Added

- Hovering a track on the map shows the name of its device in a tooltip and
  thickens the line.

## [0.4.0] — 2026-11-29

### Added

- The entities in the visual editor can be reordered by dragging them. The
  order is the order of the filter and the legend; entities without a
  `color` take theirs from the palette by position, so reordering changes
  their colours.

### Documentation

- README section on keeping a longer location history: a recorder example
  that keeps 365 days for the GPS trackers and persons and purges
  everything else daily at 10 days.

## [0.3.1] — 2026-11-28

### Changed

- With `entities` unset, the visual editor lists the auto-discovered
  trackers instead of an empty picker, so unwanted ones can simply be
  removed. The config stays on auto-discovery until the list is changed.

## [0.3.0] — 2026-11-28

### Added

- `zoom` option (1–19, also in the visual editor): the map opens centred on
  home at that zoom instead of fitting every track. Choosing a single device
  still zooms to its track.
- Under the time slider, one thin line per visible device marks, in the
  device's colour, the minutes with a recorded position.

## [0.2.0] — 2026-11-28

### Added

- Colour legend between the date bar and the map (`show_legend`, on by
  default, also in the visual editor): one entry per device with its colour
  and name. Clicking an entry filters the map to that device; clicking it
  again shows all of them.

## [0.1.2] — 2026-11-28

### Fixed

- OpenStreetMap tiles showed "Access blocked" (403): Home Assistant strips
  the Referer from every request, and OSM rejects requests without one. The
  default layer now sends the origin as Referer.

## [0.1.1] — 2026-11-28

### Fixed

- The map showed "API KEY REQUIRED" instead of streets: CARTO basemaps now
  require an API key. The default layer is now OpenStreetMap, inverted with a
  CSS filter in dark mode.

## [0.1.0] — 2026-11-28

### Added

- Map card showing the track of each `device_tracker` or `person` entity,
  built from the recorder history, with the markers following new positions
  live on today's track.
- Day navigation with previous/next arrows and a calendar, limited by
  `max_days` (default 365).
- Hour slider that shows where each device was at the chosen moment.
- Filter to show a single device or all of them.
- Automatic discovery of GPS `device_tracker` entities when `entities` is
  not set; per-entity `name` and `color`.
- Stale markers (semi-transparent, with the time of the last location) after
  `stale_after` minutes (default 30).
- Options `max_accuracy`, `show_dots`, `height`, `title`, `tile_url` and
  `language` (English and Portuguese).
- Visual editor for the common options.
- Light and dark map tiles following the Home Assistant theme.
