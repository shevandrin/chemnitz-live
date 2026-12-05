# Incremental implementation plan

Each step below is intended to be one small Git commit. Commits should remain
buildable unless the step explicitly introduces a temporary test-only change.
The order resolves external API and deployment uncertainty before building much
UI.

## 1. Replace the starter with a minimal app shell

Purpose: establish Chemnitz Live's German shell and remove template content.

Expected changes: replace `App.tsx` and starter CSS/assets with a semantic,
minimal, functional mobile-first shell, mode placeholder, loading/empty/error
regions, and basic accessibility landmarks. Defer final graphical design and
make no API calls.

Acceptance: the page identifies itself as Chemnitz Live, has no Vite demo
content, works at a narrow viewport, and all visible text is German.

Testing: `npm run lint`, `npm run build`, keyboard focus check, mobile viewport
smoke check.

## 2. Add typed domain models and pure time utilities

Purpose: make countdown and display rules independently testable.

Expected changes: add station/departure/monitor types, `FavoriteStation` with
`id` and `displayName`, and pure functions for server offset, remaining
minutes, Berlin time formatting, 30-minute filtering, past-departure removal,
sorting, `Jetzt`, and stale records. Add the smallest suitable unit-test setup
if none exists.

Acceptance: known millisecond timestamps produce deterministic countdowns and
`Europe/Berlin` absolute times; departures are limited to the next 30 minutes,
past departures are removed, less-than-one-minute departures render as
`Jetzt`, sorting is chronological, and malformed display inputs do not create
negative user-facing countdowns. The false `hasActualDeparture` case is
represented without invented schedule data.

Testing: focused unit tests plus lint/build.

## 3. Investigate and lock the CVAG transport boundary

Purpose: verify browser behavior before coupling the UI to the undocumented API.

Expected changes: add typed CVAG response parsing and a client with abort and
HTTP error handling. Record the CORS result, `hasActualDeparture: false`
investigation, request budget, and proxy decision in `docs/api.md`.

Acceptance: station and departure fixtures parse; empty, malformed, non-JSON,
and non-2xx responses become typed errors; no component knows endpoint details.

Testing: parser/client tests with mocked `fetch`; browser-origin CORS probe;
manual request budget review.

## 4. Add direct access or the minimal Worker proxy

Purpose: make the chosen frontend-to-CVAG path deployable.

Expected changes: add a separately deployable Wrangler Worker under `worker/`
with its own HTTPS URL, plus `VITE_API_BASE_URL` configuration and an example
environment file. The Worker must allow only required endpoint families,
validate station IDs and bounding boxes, support only `GET`/`OPTIONS`,
configure production/local CORS, reject all other proxy targets, preserve
upstream error statuses, and enforce a timeout. Do not deploy it automatically.

Acceptance: local Worker station and departure requests succeed through the
chosen path;
unapproved paths, methods, station IDs, and bounding boxes are rejected; CORS
works for the production frontend and local development; secrets and database
bindings are unnecessary. Direct non-browser Worker access is understood as
possible and is not treated as a security boundary.

Testing: mocked Worker tests, Worker typecheck, local `wrangler dev` HTTP
checks, CORS preflight checks, then build with a configured API base URL.

## 5. Implement nearby-station search

Purpose: fulfill the location mode's station discovery behavior.

Expected changes: geolocation adapter, pure bounding-box calculation, 300/500/
1000 m fallback, station result states, and a manual retry/favorites fallback.
Obtain location on startup in Nearby mode, on switching to Nearby, on visible
return, and on manual refresh; do not add continuous tracking.

Acceptance: permission denial, timeout, unavailable position, no stations, and
successful first/expanded searches are all understandable in German; no exact
distance sorting is implied.

Testing: geolocation and API mocks; edge cases near longitude/latitude bounds;
manual permission-denied and permission-granted checks.

## 6. Implement departures and station groups

Purpose: show the core product value.

Expected changes: fetch departures for discovered stations with a concurrency
limit, group by station, render departure rows, distinguish actual from
scheduled information, countdown, `Jetzt`, and Berlin absolute time. Preserve
successful station results when another station fails.

Acceptance: every required field is visible; groups and departures are sorted;
empty stations and partial station failures do not blank the entire page.

Testing: fixture-driven component tests and a manual production-preview check.

## 7. Implement favorites and persisted mode

Purpose: provide a useful path without geolocation.

Expected changes: on-demand station picker using the configured Chemnitz-wide
CVAG station bounding box, local name filtering, nearby-result add controls,
`FavoriteStation` persistence with names, add/remove controls, and remembered
mode. Do not request geolocation when startup restores Favorites mode. Offline
selection uses only locally available station information.

Acceptance: reload preserves favorites and mode; corrupted storage recovers;
favorites mode works with location denied and with no network during selection.

Testing: persistence tests, reload/manual storage corruption check, keyboard
and touch interaction check.

## 8. Implement refresh and visibility lifecycle

Purpose: keep data current without excessive requests.

Expected changes: 30-second visible polling, local countdown updates, manual
refresh, visibility refresh, in-flight and duplicate-request guards,
concurrency limit, obsolete-request cancellation/ignoring, last successful
update, stale-data and network-error states, partial station failures, and
capped backoff after network/429/5xx errors. Do not request GPS for each poll.

Acceptance: hidden tabs do not poll; returning visible refreshes and obtains a
fresh location only in Nearby mode; manual and scheduled refreshes cannot
overlap; concurrent departure requests stay below the configured limit;
obsolete results cannot overwrite current state; backoff follows errors; and
countdowns update without API calls. The service worker does not cache live API
responses.

Testing: fake timers and visibility event tests; request-count assertions;
manual offline/online and background-tab checks.

## 9. Add PWA installability and production metadata

Purpose: make the monitor installable and resilient on mobile.

Expected changes: manifest, icons, service worker/plugin configuration, theme
metadata, offline shell behavior, installability smoke test, and an explicit
static-assets-only cache policy that excludes live API responses.

Acceptance: production build registers the worker, manifest is valid, icons
load from the GitHub Pages subpath, and a cached shell opens offline while
clearly labeling data as unavailable/stale.

Testing: build/preview, browser Application panel, mobile install check.

## 10. Add GitHub Actions CI and Pages deployment

Purpose: automate free-tier delivery.

Expected changes: pull-request lint/build workflow and protected deployment
workflow for GitHub Pages, with documented repository settings and Worker
deployment if applicable.

Acceptance: CI passes on a clean checkout; Pages serves the app at its project
subpath; refresh/deep-link behavior is acceptable for the single-page app.

Testing: local workflow-equivalent commands and one deployed smoke test.

## 10.1 LED departure board design

Purpose: give the deployed monitor a distinctive, compact physical departure-
board visual identity without changing transport, persistence, refresh, or
deployment behavior.

Expected changes: dark LED-board design tokens, compact toolbar and segmented
mode control, station cards with direct favorite toggles, responsive
three-column departure displays, restrained dot-matrix texture, and a
self-hosted freely licensed dot-matrix font. Keep the existing application
icons and all domain/API behavior unchanged.

Acceptance: the installed mobile PWA uses a permanent dark theme; station
cards show names, favorite controls, per-station update/error states, and
adaptive LED displays with line, destination, remaining time, absolute Berlin
time, transport/timing metadata, and platform when available. Long names wrap
without horizontal scrolling, controls remain accessible, and existing modes,
favorites, geolocation, polling, countdowns, and API requests behave as
before.

Testing: `npm run test`, `npm run lint`, `npm run build`, production asset and
font precache checks, then narrow iPhone and desktop browser visual checks.

## 10.2 Application icon

Purpose: replace the provisional application icon references with the supplied
PNG icon set without changing application behavior or regenerating the artwork.

Expected changes: verify the favicon, Apple Touch Icon, regular PWA icons, and
maskable icon; keep their manifest and HTML references compatible with the
`/chemnitz-live/` base path; remove obsolete unreferenced icon files; and
document dimensions and maskable safe-area verification.

Acceptance: the production manifest references the 192 × 192, 512 × 512, and
maskable PNG assets; `index.html` references the supplied favicon and Apple
Touch Icon; all assets are present in `dist/` and the service-worker precache;
the maskable artwork remains inside the central safe area; and no application
or deployment behavior changes.

Testing: inspect PNG dimensions and maskable safe area, run `npm run test`,
`npm run lint`, and `npm run build`, then verify manifest, HTML references,
built icon files, and service-worker precache entries.

## 11. Polish accessibility and release readiness

Purpose: validate the complete first release without expanding scope.

Expected changes: semantic labels, restrained live-region status updates,
contrast/focus fixes, reduced-motion handling, error copy, v1.0.0 metadata,
dependency review, and a concise release checklist.

Acceptance: keyboard and screen-reader status changes are understandable;
touch targets are usable; countdown updates do not continuously announce;
production and development dependency audits are recorded; all requirements
in `docs/requirements.md` have an explicit test result or documented
limitation; and `CHANGELOG.md` plus `docs/release-checklist.md` are ready for
review.

Testing: lint/build, full automated suite, `npm audit`, narrow mobile viewport
checks at 320/375/390/430 CSS pixels, desktop checks, offline, permission, and
stale-data scenarios. Browser-only checks that cannot run in the current
environment must remain explicitly documented.
