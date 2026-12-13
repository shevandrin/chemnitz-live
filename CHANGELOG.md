# Changelog

## [1.1.2] - Unreleased

### Included

- Optional platform grouping remains disabled by default and preserves the
  persistent platform preference.
- Hardened prompt-based PWA updates with lifecycle states, waiting-worker
  deduplication, dismissal and reopening, activation progress, timeout and
  failure recovery, and a single guarded reload path.
- Dependency-free build artifact validation for generated and precached assets.
- Post-deployment Pages smoke checks with MIME, body-size, SHA-256, and
  expected-build verification, plus bounded CDN propagation retries.
- Remote validator regression fix for URL/string base-path handling, with
  contextual stack-trace reporting and remote-path integration coverage.
- GitHub Actions artifact transfer upgraded to
  `actions/upload-artifact@v6.0.0` and `actions/download-artifact@v7.0.0`.

### Verification status

- Automated lint, tests, production build, local artifact validation, and
  remote artifact validation pass; the latest test run has 133 tests across 20
  files.
- `npm audit --omit=dev` reports no production vulnerabilities.
- The full audit retains four moderate build-toolchain findings; no forced
  fixes were applied.
- Build A passed all 9 production checks and Build B passed all 18 production
  checks, including GitHub Actions and post-deployment artifact validation.
- Physical iPhone verification confirmed update deduplication, dismissal,
  reopening, activation, reload handling, data preservation, offline startup,
  and dark amber/Doto styling after standalone-PWA relaunch.
- Activation-timeout recovery and newer-worker detection after dismissal have
  automated coverage but were not independently forced on a physical iPhone.
- The original iPhone black-and-white styling regression was not reproduced in
  Build A or Build B, but its exact root cause was not established.

### Release status

v1.1.2 is prepared for publication but has not been tagged or published. The
release recommendation is GO after final release-owner approval. The next
planned feature release remains v1.2.0 — Multimodal Transport.

## [1.1.1] - Unreleased

### Added

- Optional departure grouping by the platform information returned by CVAG,
  disabled by default.
- Natural platform ordering and chronological ordering within each group.
- Separate handling for departures without platform information.

### Improved

- Stations without platform data retain the existing flat chronological layout.
- Platform grouping remains compatible with personalized departure horizons and
  station-wide 30-minute horizon expansion, without additional requests.

### Limitations

- Platform availability is incomplete and station-dependent. Missing values are
  never inferred from lines, destinations, or static mappings.
- CVAG usage conditions, rate limits, and long-term availability remain
  unverified.

### Release status

The platform-grouping implementation and its historical manual verification
record are preserved. The platform preferences and PWA reliability work is
prepared under v1.1.2; production and physical-device verification remain
pending.

## [1.1.0] - 2026-12-05

### Added

- Configurable nearby station search with automatic 300/500/1000 metre
  expansion and manual 100–1000 metre radius selection.
- Configurable departure horizons of 15, 30, 45, and 60 minutes.
- Compact, collapsible settings panel with German labels and reset controls.
- Versioned localStorage persistence for validated personalization settings,
  while preserving existing favorites and application mode data.
- Independent per-station departure horizon expansion by 30 minutes, capped at
  a 90-minute effective horizon.

### Improved

- Departure horizons are filtered locally from retained API data without
  additional requests when settings or station expansion changes.
- Search-radius changes are debounced and obsolete searches are cancelled or
  ignored.
- Refresh, visibility, countdown, cancellation, stale-data, and partial
  failure behavior remain bounded and lifecycle-aware.
- Settings and per-station controls include accessible labels, keyboard
  support, visible focus, and mobile-sized touch targets.

### Limitations

- Configured horizons display only departures returned by CVAG; they do not
  guarantee complete timetable coverage for the selected period.
- CVAG usage conditions, rate limits, and long-term availability remain
  unverified.
- CVAG provides no station coordinates, so the application does not claim
  exact distance-based ordering.

### Release status

v1.1.0 was published on 2026-12-05. The v1.0.0 entry below remains the
historical stable release record.

GitHub Release: <https://github.com/shevandrin/chemnitz-live/releases/tag/v1.1.0>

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

The next planned milestone is v1.2.0 — Multimodal Transport.

