# Requirements

## Product goal

Chemnitz Live is a mobile-first, installable PWA that shows relevant public
transport departures immediately. It is a personal departure monitor, not a
journey planner.

The first release must operate without registration, login, or a persistent
application database and remain within free service tiers.

## Modes

### In meiner Nähe

1. Request browser geolocation when the app opens.
2. Query stations in a bounding box centered on the user.
3. Use automatic nearby search by default. Automatic mode starts at 300 m in
   each direction and retries with 500 m and then 1000 m if no stations are
   returned. Manual mode uses only the configured radius without expansion.
4. Fetch departures for discovered stations.
5. Group results by station and sort each group chronologically.

The API currently returns no station coordinates, so the app must not claim to
sort stations by exact distance. The station list is ordered by the API or by a
stable local rule until coordinates become available.

### Favoriten

- Users can select stations manually from a station picker.
- Users can add and remove favorite stations.
- Favorites are stored in localStorage as station identifier and display name:

  ```ts
  interface FavoriteStation {
    id: string;
    displayName: string;
  }
  ```

- Favorite names remain available without a network connection.
- Favorites work without geolocation.
- The application must not request geolocation on startup when the restored
  mode is `Favoriten`.
- The last selected mode is remembered.

### Manual station selection

- Load the station list on demand when the picker is opened.
- Use the CVAG station endpoint with a configured bounding box covering
  Chemnitz. The initial proposed box is `minLat=50.70`, `maxLat=50.90`,
  `minLon=12.70`, `maxLon=13.15`; keep it configurable because the API does
  not provide station coordinates.
- Filter station names locally after the list has loaded; do not request the
  API for every search input change.
- Allow stations from nearby results to be added directly to favorites.
- Offline selection is limited to station information already stored locally.

## Departure display

Every departure shows:

- line number;
- transport type, such as bus or tram;
- destination;
- remaining time in minutes as the primary value;
- absolute `HH:mm` time in `Europe/Berlin` as a secondary value;
- an indicator distinguishing real-time data from scheduled information.

Initial display rules are: show departures in the next 30 minutes, remove
departures already in the past, and sort chronologically within each station.
Departures less than one minute away are displayed as `Jetzt`. The absolute
`HH:mm` time is always visible, with remaining minutes as the primary value.
The API behavior when `hasActualDeparture` is false must be investigated; the
application must not invent scheduled departure fields or timestamps.

Personalization supports global departure horizons of 15, 30, 45, and 60
minutes, with 30 minutes as the default. An individual station may be expanded
by 30 minutes beyond the selected global horizon, up to a maximum effective
horizon of 90 minutes. The application displays only departures actually
returned by CVAG; configured values do not guarantee that the API provides
data for the complete period. The expansion control is shown only when
additional returned departures are available, and expanding or collapsing a
station does not trigger an API request.

## Refresh and lifecycle

- Refresh departure data automatically every 30 seconds while visible.
- Update countdowns locally between requests.
- Provide manual refresh.
- Refresh when the document becomes visible again.
- In `In meiner Nähe` mode, obtain the current location on startup, when
  switching to Nearby, when returning after the app was hidden, and on manual
  refresh. Do not introduce continuous GPS tracking.
- Regular 30-second departure polling must reuse the last location and must not
  request GPS every cycle.
- Suspend unnecessary polling while hidden.
- Show the last successful update time.
- Handle network errors, stale data, and unavailable/denied geolocation
  gracefully.
- Avoid duplicate or excessive requests, including overlapping refreshes.
- Limit concurrent station departure requests and handle partial station
  failures independently.
- Cancel or ignore outdated requests when the mode or location changes.
- Apply conservative backoff after network errors, HTTP 429, and upstream
  server errors.
- Do not cache live API responses in the PWA service worker.

## Platform and language

- React, TypeScript, Vite, and a PWA service worker.
- GitHub Pages frontend deployment.
- GitHub Pages frontend and, if required, a separately deployed Cloudflare
  Worker with its own HTTPS URL; configure the frontend API endpoint with
  `VITE_API_BASE_URL`.
- German UI.
- Mobile-first layout and touch-friendly controls.
- The current released interface uses the approved permanent dark LED
  departure-board design; future work must preserve its minimal presentation.
- Platform grouping is an optional presentation setting, disabled by default.
  When enabled and platform information is available, visible departures may
  be grouped by normalized platform. Stations without platform data retain the
  flat chronological layout; missing platforms are never inferred.

## Non-functional acceptance criteria

- A first meaningful departure view is available after a successful request.
- The app remains understandable when there are no stations, no departures,
  stale data, denied location, or a failed request.
- No location or favorites leave the browser except as needed for the station
  request.
- Production assets can be served from a GitHub Pages project subpath.
- The app can be installed where the browser supports PWA installation.
- The released interface uses a permanent dark, accessible LED departure-board
  presentation while keeping domain behavior independent from visual styling.

## Out of scope

Journey planning, route search, ticketing, accounts, authentication, a
persistent backend database, paid hosting, and a native iOS widget are outside
the initial scope.
