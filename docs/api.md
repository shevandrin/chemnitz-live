# API contracts and technical investigation

## Verified CVAG endpoints

The following endpoints were manually tested with HTTPS requests and returned
JSON without authentication.

### Station search

```http
GET https://www.cvag.de/eza/mis/stations?minLat={minLat}&maxLat={maxLat}&minLon={minLon}&maxLon={maxLon}
```

Example response:

```json
{
  "stations": [
    { "mandator": "CAG", "number": 75, "displayName": "Roter Turm" },
    { "mandator": "CAG", "number": 131, "displayName": "Zentralhaltestelle" }
  ]
}
```

The application identifier is `${mandator}-${number}`, for example `CAG-75`.
The response contains no coordinates. Do not calculate exact distances from
this response.

### Station departures

```http
GET https://www.cvag.de/eza/mis/stops/station/{stationId}
```

Example response:

```json
{
  "stops": [
    {
      "destination": "Gablenz",
      "serviceType": "TRAM",
      "hasActualDeparture": true,
      "actualDeparture": 1796390570000,
      "line": "5",
      "platform": null
    }
  ],
  "now": 1796390345706
}
```

`actualDeparture` and `now` are Unix timestamps in milliseconds. `now` is the
server reference time for the response. The client should record its receive
time and derive a small server-to-client offset, then calculate countdowns
from elapsed local time rather than repeatedly querying the API.

The initial parser should tolerate nullable `platform` and preserve unknown
service types as displayable values. Invalid or incomplete records should be
rejected with a useful diagnostic rather than crashing the UI.

The normalized `platform` value is preserved for presentation grouping. The
value is trimmed when used as a group identifier, while unfamiliar non-empty
identifiers remain valid. Platform grouping is applied only to the current
already-filtered departure list; missing platform data is not inferred from
lines, destinations, or static station mappings.

Platform availability is incomplete and station-dependent. Observed responses
show substantial variation between stations, so the absence of a platform
must not be interpreted as evidence that no platform exists.

## Investigation results (2026-12-04)

The endpoints were queried directly over HTTPS from the development
environment:

- Station search returned `HTTP 200`, `content-type: application/json;charset=UTF-8`,
  `cache-control: no-store`, and a large station array for the configured
  Chemnitz-area bounding box. The records matched the documented
  `mandator`, numeric `number`, and `displayName` shape.
- Station departures for `CAG-18` returned `HTTP 200` with `stops` and numeric
  `now`. The response included nullable `platform` values and both `TRAM` and
  `hasActualDeparture` values.
- The live departure response included a record with
  `hasActualDeparture: false` and a numeric `actualDeparture`, but no separate
  `scheduledDeparture` field. The client therefore maps a supplied numeric
  timestamp with the flag set to false to a `scheduled` timing candidate. This
  is an explicit, reversible implementation decision; CVAG has not documented
  that field's semantics. If the timestamp is absent or null, the client uses
  `unknown` timing and does not invent one.
- The observed `now` and `actualDeparture` values are Unix milliseconds. The
  observed `now` agreed with the HTTP `Date` header within the request timing,
  and formatting the departure in `Europe/Berlin` produced the expected local
  CET time. More samples across daylight-saving transitions are still needed.

The raw observations were made on 2026-12-04 and are not a guarantee of future
response stability.

## Departure horizon investigation (2026-12-05)

As the first v1.1.0 personalization investigation, the departure endpoint was
sampled once for four representative stations. The requests were made on
2026-12-05 at approximately 17:48 CET. The `now` value from each response was
used as the reference rather than the local request time. Counts include
timestamped departures at or after the response's `now`; departures already in
the past are excluded.

| Station | Station name | Response `now` (CET) | Returned stops | Maximum future departure (CET) | Within 15 min | 30 min | 45 min | 60 min | 75 min | 90 min | 120 min |
| --- | --- | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `CAG-131` | Zentralhaltestelle | 17:48:52 | 53 | 18:45:30 (56.6 min) | 23 | 37 | 45 | 51 | 51 | 51 | 51 |
| `CAG-75` | Roter Turm | 17:48:52 | 16 | 18:46:30 (57.6 min) | 7 | 10 | 14 | 15 | 15 | 15 | 15 |
| `CAG-18` | Tschaikowskistr. | 17:48:52 | 6 | 18:23:30 (34.6 min) | 2 | 4 | 6 | 6 | 6 | 6 | 6 |
| `CAG-732` | Wüstenbrand, Kühlhaus | 17:48:52 | 0 | No future departure | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

The busy central stations returned more records and reached approximately
56–58 minutes, while the less frequently served station returned six records
ending at approximately 35 minutes. The empty response for `CAG-732` was a
valid successful response, not an API error.

The sample therefore does not demonstrate that the endpoint reliably provides
departures through 90 or 120 minutes. Counts plateaued at 60 minutes and did
not increase for the 75-, 90-, or 120-minute calculations. This is consistent
with a response limited by a finite number of returned departures, timetable
availability, or both. Four requests cannot distinguish those possibilities,
and no undocumented horizon or count parameter was assumed or tested.

The sampled future departures included both confirmed and unconfirmed timing:

- `CAG-131`: 47 confirmed and 4 unconfirmed future departures.
- `CAG-75`: 14 confirmed and 1 unconfirmed future departure.
- `CAG-18`: 6 confirmed and 0 unconfirmed future departures.
- `CAG-732`: no departures.

Unconfirmed records still carried numeric `actualDeparture` values in these
responses, but their timestamps remain scheduled candidates under the existing
client interpretation. They were counted for horizon coverage but must not be
presented as confirmed real-time information.

### Horizon recommendation

The product requirements now define global horizons of 15, 30, 45, and 60
minutes, with 30 minutes as the default. A station can be expanded by 30
minutes beyond the selected global horizon, with a maximum effective horizon
of 90 minutes. The sample supports implementing these display controls with
availability-dependent results: the client must display only departures
returned by CVAG and must not imply that the configured period is guaranteed.

The observed response horizon is not treated as a documented API limit. The
sample reached approximately 35–58 minutes, and its counts plateaued after
60 minutes, but this does not establish a provider guarantee or explain
whether the response is limited by count, timetable availability, or another
constraint. CL-111 and CL-114 may proceed with these limitations documented.
The per-station control must be shown only when additional returned
departures are available, and expanding or collapsing it must not trigger an
API request.

### Verified transport classification

Targeted departure requests to `CAG-75` and `CAG-131` on 2026-12-05 returned
the following service types:

- `BUS` for bus departures.
- `TRAM` for tram departures.
- `CHEMNITZBAHN` for City-Bahn departures, including lines `C11`, `C13`,
  `C14`, and `C15` in the sampled responses.

The client maps only these exact, case-insensitive service types to the
transport indicators `B`, `T`, and `C`. Any other non-empty service type is
mapped to `V` (`Unbekanntes Verkehrsmittel`). A missing service type makes the
response structurally invalid and is rejected; it is not guessed as an
unknown departure. The samples confirm the current rule but are not an
exhaustive catalogue of future CVAG values. No line-based City-Bahn rule is
used because the API provides the direct `CHEMNITZBAHN` value.

## Client access and proxy

The tested CVAG response did not include `Access-Control-Allow-Origin`, so
direct browser access is expected to fail in many deployments. This must be
confirmed from the actual browser origin during the API spike.

If required, use a separately deployed Cloudflare Worker with its own HTTPS URL.
The frontend must receive its base URL through `VITE_API_BASE_URL`; GitHub
Pages does not provide reverse-proxy routing to the Worker.

```text
frontend -> VITE_API_BASE_URL -> Cloudflare Worker HTTPS URL -> www.cvag.de/eza/mis/*
```

The Worker must:

- allow only the station bounding-box and station-departure endpoint families;
- validate station identifiers and all bounding-box parameters, including
  numeric ranges and `min < max` relationships;
- support only the necessary HTTP methods, initially `GET` and `OPTIONS`;
- configure CORS for the production GitHub Pages origin and local development;
- validate upstream status and content type;
- avoid caching live departures and must not become a general-purpose proxy,
  database, or application backend.

CORS protects browser callers from unauthorized origins; it does not prevent
non-browser clients from calling the Worker URL directly.

## CORS and deployment decision

Both endpoint responses returned no `Access-Control-Allow-Origin` header when
queried with an `Origin` request header. This is strong evidence that direct
browser fetches from GitHub Pages will fail CORS, but a terminal request does
not reproduce browser enforcement. A browser-origin test from the actual local
and production origins remains required.

The API client therefore supports a configurable `VITE_API_BASE_URL`. The
separately deployed Cloudflare Worker is the intended production transport;
GitHub Pages cannot route API requests to it.

## Cloudflare Worker implementation

The Worker is implemented in [`worker/src/index.ts`](../worker/src/index.ts)
and configured by [`worker/wrangler.toml`](../worker/wrangler.toml). Its
upstream host is a constant (`https://www.cvag.de`); request input cannot select
another host or redirect target. Only the two required endpoint families are
allowed, with `GET` and `OPTIONS` methods.

The Worker rejects unexpected query parameters, duplicate parameters, invalid
station IDs, coordinates outside latitude/longitude ranges, inverted bounds,
and bounding boxes larger than `0.25` degrees latitude or `0.5` degrees
longitude. The latter limits are larger than the configured Chemnitz-wide box
(`50.70..50.90`, `12.70..13.15`) while preventing broad proxy use.

Responses are marked `Cache-Control: no-store`. Upstream status codes are
preserved, including `429` and `5xx`, and `Retry-After` is forwarded when
present. For allowlisted browser origins, the Worker exposes `Retry-After` via
`Access-Control-Expose-Headers` so the frontend can honor the server delay.
Upstream redirects are rejected and requests time out after the
configured limit (8 seconds in the Wrangler configuration). The Worker uses
`redirect: "manual"` because workerd requires an additional compatibility flag
for `redirect: "error"`; no redirect is followed. The Worker does not log
request coordinates or station IDs and has no database, authentication, or
paid-service binding.

For local diagnosis only, the `dev` Wrangler environment enables
`DEV_DIAGNOSTICS=true`. It logs the upstream exception type and message without
logging the request URL, station identifier, or coordinates. The production
environment does not enable this flag, and production responses remain generic.

The explicit CORS allowlist is configured through `ALLOWED_ORIGINS` and
contains `https://shevandrin.github.io`, `http://localhost:5173`, and
`http://127.0.0.1:5173` by default. CORS is not authentication; non-browser
clients can still call the Worker URL.

## Worker setup and deployment

The repository includes Wrangler as a development dependency. A free
Cloudflare account is sufficient:

```bash
npm install
npx wrangler login
npm run worker:typecheck
npm run worker:dev
```

`worker:dev` starts the local Worker, normally at
`http://localhost:8787`. In another terminal, test it with:

```bash
curl -i \
  -H 'Origin: http://localhost:5173' \
  'http://localhost:8787/eza/mis/stations?minLat=50.70&maxLat=50.90&minLon=12.70&maxLon=13.15'

curl -i \
  -H 'Origin: http://localhost:5173' \
  'http://localhost:8787/eza/mis/stops/station/CAG-18'

curl -i -X OPTIONS \
  -H 'Origin: http://localhost:5173' \
  -H 'Access-Control-Request-Method: GET' \
  'http://localhost:8787/eza/mis/stops/station/CAG-18'
```

After reviewing local behavior, deploy manually from the repository root:

```bash
npm run worker:deploy
```

Wrangler prints the deployed HTTPS URL. Do not put that URL in the repository
until the deployment exists. Set it locally in `.env.local` or in the GitHub
Pages build environment using the root origin only:

```bash
VITE_API_BASE_URL=https://<your-worker-subdomain>.<your-account>.workers.dev
```

Do not append `/eza/mis`; the frontend API client constructs that path. The
placeholder environment file is [`.env.example`](../.env.example).

After setting the URL, run `npm run build` and verify browser requests from
both `http://localhost:5173` and the deployed
`https://shevandrin.github.io` origin. Check the browser Network panel for
`Access-Control-Allow-Origin` and confirm that a non-allowlisted origin is not
granted CORS access. Deployment is intentionally not automated by this step.

## Risks and open questions

- CVAG has not published an official contract, usage terms, rate limits, or
  availability guarantee.
- Response fields and timestamp semantics may change without notice.
- It is not yet known whether `now` and `actualDeparture` use the same clock
  basis in all situations.
- Browser CORS behavior must still be tested from the actual GitHub Pages
  origin and local dev; the terminal header probe is not a browser test.
- The production Worker URL and production/local CORS origins are configured
  in the repository; browser-origin CORS must still be checked against the
  deployed frontend as part of release verification.
- The API does not expose station coordinates, so nearby results cannot be
  ranked by distance.
- The meaning and reliability of `actualDeparture` when
  `hasActualDeparture: false` remain undocumented, even though a timestamp was
  observed in the live response.
- Accessibility and browser support for geolocation, notifications, and PWA
  installation need validation on real mobile browsers.

## Request budget and refresh policy

The usage conditions and rate limits are unverified, so the first release must
remain conservative. With a 30-second visible polling interval, one nearby
refresh performs one station-search request only when location is refreshed,
then up to one departure request per discovered station. For `N` stations this
is approximately `N` departure requests per cycle, or `2N` per minute, plus
location-triggered station searches. Favorites mode avoids station search and
performs up to `N` departure requests per cycle.

The implementation must cap concurrency, deduplicate station IDs, prevent
overlapping cycles, abort or ignore obsolete requests, suspend polling while
hidden, and use conservative exponential backoff with a cap after network,
429, and upstream 5xx failures. Partial station failures must not discard
successful station results.

The service worker may cache the application shell, but never live CVAG or
Worker API responses.

The current refresh policy polls departures every 30 seconds while visible and
updates local countdown rendering every second without another request. Each
station is considered potentially stale after 120 seconds since its own last
successful update; a failed station is marked stale immediately while its
previous data is retained. Transient network, timeout, HTTP 429, and HTTP 5xx
failures use delays of 5, 15, 30, 60, 120, then 300 seconds. A valid
`Retry-After` value is honored exactly, even when it exceeds 300 seconds; the
300-second cap applies only to client-generated exponential backoff, so the
client never retries earlier than requested by the server. Permanent client
errors are not retried aggressively. A completely successful cycle resets the
backoff and updates the global successful-update timestamp. Each station also
tracks its own last successful update and freshness independently. Failed
station requests retain their previous successful data when available and do
not make successfully refreshed stations stale.

The official [CVAG privacy information](https://www.cvag.de/datenschutz) says
that timetable, real-time, and stop-timetable services use VMS servers, but it
does not publish a machine-readable contract or rate-limit policy for these
endpoints. No public CVAG rate limit or API usage condition was found during
this investigation. Treat availability, permitted usage, and rate limits as
release risks and seek operator confirmation before sustained public use.

## Investigation acceptance criteria

Before production API integration, document the result of:

1. Browser-origin CORS tests for station and departure endpoints.
2. A malformed/empty/error response matrix.
3. Timestamp and timezone checks against a known current departure.
4. A conservative request budget for one visible app session.
5. A decision to use direct CVAG access or the Worker proxy, with the reason.
6. The actual response shape and handling decision when `hasActualDeparture`
   is false.

## Reproducible manual checks

Run these commands from a networked environment. Replace the origin with the
actual local or GitHub Pages origin when testing CORS:

```bash
curl -i \
  -H 'Origin: https://example.github.io/chemnitz-live/' \
  'https://www.cvag.de/eza/mis/stations?minLat=50.830&maxLat=50.835&minLon=12.915&maxLon=12.925'

curl -i \
  -H 'Origin: https://example.github.io/chemnitz-live/' \
  'https://www.cvag.de/eza/mis/stops/station/CAG-18'

curl -sS \
  'https://www.cvag.de/eza/mis/stops/station/CAG-18' \
  | jq '.stops[] | select(.hasActualDeparture == false)'
```

For the actual browser CORS check, serve the app locally or open the deployed
frontend, then run each request in DevTools Console:

```js
fetch('https://www.cvag.de/eza/mis/stations?minLat=50.830&maxLat=50.835&minLon=12.915&maxLon=12.925')
  .then((response) => response.json())
  .then(console.log)
  .catch(console.error)

fetch('https://www.cvag.de/eza/mis/stops/station/CAG-18')
  .then((response) => response.json())
  .then(console.log)
  .catch(console.error)
```

Inspect the browser console for a CORS error and the Network panel for the
response headers. To check timestamp conversion without assuming the machine's
local timezone:

```bash
node -e "for (const ms of [1796418242131, 1796421180000]) console.log(new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'full', timeStyle: 'long' }).format(new Date(ms)))"
```
