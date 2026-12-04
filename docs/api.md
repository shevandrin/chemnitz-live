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

## Risks and open questions

- CVAG has not published an official contract, usage terms, rate limits, or
  availability guarantee.
- Response fields and timestamp semantics may change without notice.
- It is not yet known whether `now` and `actualDeparture` use the same clock
  basis in all situations.
- CORS behavior must be tested from the GitHub Pages origin and local dev.
- The Worker deployment URL, production origin, and local development origin
  must be configured before release.
- The API does not expose station coordinates, so nearby results cannot be
  ranked by distance.
- The `hasActualDeparture: false` response shape and any scheduled timestamp
  fields are not yet understood; do not infer them until investigated.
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

## Investigation acceptance criteria

Before production API integration, document the result of:

1. Browser-origin CORS tests for station and departure endpoints.
2. A malformed/empty/error response matrix.
3. Timestamp and timezone checks against a known current departure.
4. A conservative request budget for one visible app session.
5. A decision to use direct CVAG access or the Worker proxy, with the reason.
6. The actual response shape and handling decision when `hasActualDeparture`
   is false.
