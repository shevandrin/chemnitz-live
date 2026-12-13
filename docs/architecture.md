# Proposed architecture

## Guiding principle

Keep the app as a small client-side state machine with explicit boundaries:
API transport, domain transformations, persistence, lifecycle refresh, and UI.
Avoid a global state library, routing, a data-fetching framework, or a backend
database until a demonstrated requirement needs one.

## Layers

```text
React UI
  -> app controller/hook (mode, refresh, visibility, errors)
  -> domain services (bbox, departure time, sorting, grouping)
  -> API client (fetch + validation + configured base URL)
  -> CVAG or separately deployed Worker HTTPS URL

React UI <-> localStorage adapter (favorites, last mode, and validated settings)
```

### API client

One typed client owns station search and station departures. It accepts an
endpoint base URL, uses `fetch`, applies an abort signal, validates the
response shape, and returns typed data or a typed error. UI components never
construct CVAG URLs.

### Domain model

Use small types for `Station`, `Departure`, `TransportMode`, `MonitorMode`, and
refresh state. Keep raw API fields separate from display formatting. A time
module should:

- calculate the server clock offset from response `now` and receive time;
- produce remaining minutes from a fixed reference instant;
- format absolute times using `Europe/Berlin`;
- identify stale/past records consistently.

### Location and bounding boxes

The location adapter wraps `navigator.geolocation`. A pure bounding-box helper
converts radius-in-metres to latitude/longitude deltas using the latitude
dependent longitude scale. Automatic nearby search keeps the existing
`[300, 500, 1000]` metre attempts. Manual mode uses one validated 100–1000
metre radius without expansion. The UI receives permission denied,
unavailable, and timeout as distinct enough states to offer a favorites
fallback.

### Persistence

A versioned localStorage adapter stores only non-sensitive preferences. The
existing favorites and monitor-mode keys remain backward compatible. A
separate versioned settings key stores:

```ts
{
  version: 1,
  settings: {
    nearbySearchMode: 'automatic' | 'manual',
    nearbyRadiusMeters: number,
    departureHorizonMinutes: 15 | 30 | 45 | 60,
    platformGroupingEnabled: boolean
  }
}
```

The settings defaults are automatic nearby search, 300 metres, a 30-minute
departure horizon, and disabled platform grouping. Radius and horizon values
are validated independently; malformed fields fall back to their own defaults.
Missing or invalid platform-grouping values fall back to `false`. Coordinates,
departure data, API responses, and station expansion state are never persisted.

The settings panel is a controlled presentation component. Its expanded state
is ephemeral, and opening or interacting with it does not own or trigger API
or geolocation operations. App-level settings changes are persisted through
the versioned storage adapter. Search mode changes apply immediately; manual
radius changes are debounced for approximately 400 ms and reuse the latest
in-memory coordinates when available. Changing only the departure horizon
re-filters retained data locally and does not trigger a request.

The existing favorites and mode data remain in their existing separate keys:

```ts
{
  version: 1,
  favorites: Array<{
    id: string,
    displayName: string
  }>
}

mode: 'nearby' | 'favorites'
```

Departure station groups retain validated, non-persisted departures in memory
through the maximum effective 90-minute horizon separately from the current
display list. The application now re-filters retained data locally using the
selected global horizon in both modes without another API request. Per-station
expansion adds 30 minutes to the selected horizon, capped at 90 minutes, and
also re-filters retained data locally without another API request. Expansion
is keyed by station ID and remains ephemeral. It survives refreshes, countdown
updates, station-object replacement, ordering changes, and global horizon
changes, but resets when the monitor mode or actual station membership changes.

Platform grouping is an optional, presentation-only transformation of the
already filtered visible departures and is disabled by default. When enabled
and at least one visible departure has a normalized platform value, the UI
groups departures by that value and places missing-platform departures last.
When disabled or when all visible values are missing, the existing flat
chronological list is preserved. Changing the option does not mutate retained
data or trigger API requests.

Favorite display names are persisted with IDs so favorites remain useful
offline. Reads must tolerate missing, malformed, or old data and fall back
safely. Restoring `favorites` mode must not trigger geolocation.

### Refresh controller

The controller owns one in-flight request at a time, a 30-second visible
interval, a visibility-change listener, manual refresh, and per-station
last-successful update metadata. In Nearby mode, location is obtained at
startup, mode switch, visibility return, and manual refresh, but not during
each polling interval.
Countdown rendering uses local state/timers and does not call the API. Hidden
tabs clear the interval; becoming visible triggers a refresh subject to the
in-flight guard. Departure requests have a concurrency limit, obsolete
requests are aborted or ignored, partial failures are retained, and network,
429, and 5xx errors trigger client-generated capped backoff. An explicit
`Retry-After` value from the server is honored without the client cap.

## Suggested source structure

```text
src/
  api/cvagClient.ts
  api/cvagSchemas.ts
  domain/departures.ts
  domain/geo.ts
  domain/time.ts
  api/cvagClient.ts
  api/cvagTypes.ts
  persistence/preferences.ts
  app/useDepartureMonitor.ts
  components/ModeToggle.tsx
  components/StationGroup.tsx
  components/DepartureRow.tsx
  components/StatusMessage.tsx
  App.tsx
```

The exact file split may stay smaller if a module remains easy to test. Do not
create a folder or abstraction without a consumer.

## Deployment shape

GitHub Actions lint and build on pull requests and publish the Vite build to
GitHub Pages only after a successful `main` validation. Vite's `base` must
support the repository subpath. PWA assets and the service worker use the same
base path. The Worker is deployed separately and exposes its own HTTPS URL;
GitHub Pages does not route requests to it. Set the frontend base URL with
`VITE_API_BASE_URL` at build time. The Worker allows only the required CVAG
endpoint families, validates station IDs and bounding-box parameters,
supports only `GET` and `OPTIONS`, and configures CORS for production and
local development origins. CORS is not intended to block non-browser clients.

The repository Worker lives under `worker/`, uses Wrangler, and is typechecked
as part of the production build. It has no shared runtime state with the React
frontend.

The service worker caches only the application shell and static assets. It
must not cache live departure or station API responses.

PWA builds use `vite-plugin-pwa`. Production builds default to the GitHub
Pages base path `/chemnitz-live/`, while local development uses `/`. The
manifest, icons, and service-worker registration follow that base path. The
service worker uses a prompt-style update flow and does not force an
unexpected reload while departure information is being viewed.

The first implementation should use a minimal, functional, accessible
interface. The current visual direction is a permanent dark LED departure
board: station cards use dark surfaces, departure data uses bright amber Doto
dot-matrix typography (including a heavier 700 weight) with a barely visible
dot texture, and system typography is
used for controls and status messages. Doto is self-hosted under the SIL Open
Font License; its license is kept beside the font assets. This visual layer
does not own or change domain, API, persistence, geolocation, or refresh logic.

## Security and privacy

Use HTTPS in production, do not persist precise location, do not log personal
location or favorites, restrict the Worker to read-only CVAG paths, and keep
all external data untrusted and validated.
