# Changelog

## [1.0.0] - Released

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
- The CVAG API is undocumented and remains an external dependency risk.
- GitHub Pages and the Cloudflare Worker are separate free-tier deployments;
  rollback and availability depend on those providers.

### Release verification

- CL-104 iPhone PWA update detection, notification display, `Später`
  dismissal, natural activation after application closure, explicit
  `Jetzt aktualisieren` activation, and local data preservation were verified.
- CL-115 version and build identifier display, commit matching, offline
  behavior, and preservation of favorites and selected mode were verified.
- Automated validation, production artifact checks, and
  `npm audit --omit=dev` passed. The full development dependency tree retains
  four moderate findings associated with the PWA build toolchain; no forced
  upgrade was applied.

### Release status

- CL-102 final manual verification is complete.
- The release owner accepted the documented CVAG API and development-tooling
  risks.
- v1.0.0 publication and GitHub Release creation are complete.

GitHub Release: <https://github.com/shevandrin/chemnitz-live/releases/tag/v1.0.0>

The next planned milestone is v1.1.0 — Personalization.

