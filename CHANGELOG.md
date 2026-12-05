# Changelog

## [1.0.0] - proposed

### Added

- Nearby station search with native browser geolocation.
- Favorites with validated local persistence and offline station names.
- Real-time departure loading with bounded concurrency and partial failures.
- Visible-only polling, local countdown updates, stale-data handling, and
  conservative backoff with explicit `Retry-After` support.
- Narrow Cloudflare Worker proxy for the required CVAG station and departure
  endpoints.
- Installable GitHub Pages PWA with static-only precaching and prompt updates.
- Permanent dark LED departure-board interface with self-hosted Doto fonts.
- Amber dot-matrix tram application icons and Apple Touch Icon.

### Limitations

- CVAG API terms, rate limits, and long-term availability remain unverified.
- The API provides no station coordinates, so stations are not distance-ranked.
- `hasActualDeparture: false` remains an unconfirmed scheduled candidate; the
  app does not claim that it is real-time data.
- Browser, iOS, accessibility, offline, and production smoke checks still
  require final manual verification from the release checklist.

