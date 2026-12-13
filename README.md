# Chemnitz Live

Chemnitz Live is a lightweight, mobile-first PWA for checking real-time public
transport departures in Chemnitz. It is a personal departure monitor, not a
journey planner: open it, see useful departures, and close it.

The frontend is hosted on GitHub Pages. If direct browser access
to CVAG is blocked by CORS, a separately deployed Cloudflare Worker with its
own HTTPS URL will proxy only the required read-only requests. The frontend
selects that URL through `VITE_API_BASE_URL`.

## Current status

The stable v1.0.0 release is published. The repository
contains the React
application, CVAG transport boundary, nearby and favorites flows, refresh
lifecycle, accessible LED departure-board UI, and installable PWA metadata.
The product requirements, technical investigation, architecture, and
incremental delivery plan are in the [`docs/`](docs/) directory.

Production frontend: <https://shevandrin.github.io/chemnitz-live/>

Production API proxy: <https://chemnitz-live-api.shevandrin.workers.dev>

GitHub Release: <https://github.com/shevandrin/chemnitz-live/releases/tag/v1.0.0>

Latest published release: <https://github.com/shevandrin/chemnitz-live/releases/tag/v1.1.0>

Chemnitz Live v1.1.0 — Personalization was released on 2026-12-05. It provides
configurable nearby search, configurable departure horizons, persisted settings,
and request-free per-station horizon expansion. CVAG availability limitations
remain documented in
[`docs/api.md`](docs/api.md).

The v1.1.2 Platform Preferences & PWA Reliability release is prepared for
publication but has not been published. It includes optional platform grouping,
disabled by default, persistent platform preferences, hardened prompt-based PWA
updates, and GitHub Pages artifact integrity checks. Build A and Build B
production checks, post-deployment validation, and primary physical iPhone
verification passed. Activation-timeout recovery and newer-worker detection
after dismissal have automated coverage but were not independently forced on a
physical iPhone. The original styling regression was not reproduced, but its
exact root cause was not established.

The frontend is a static GitHub Pages application. The Worker is deployed
separately and remains a narrow, read-only proxy for the two required CVAG
endpoint families.

## Development

```bash
npm install
npm run dev
```

Available checks:

```bash
npm run lint
npm run build
npm run test
npm run verify:pages-artifact -- --expected-build-id local
npm audit --omit=dev
npm audit
```

For a production-like local build, set the public API configuration explicitly:

```bash
VITE_API_BASE_URL=https://chemnitz-live-api.shevandrin.workers.dev \
VITE_BASE_PATH=/chemnitz-live/ npm run build
```

Worker development commands:

```bash
npm run worker:dev
npm run worker:typecheck
```

## Product documentation

- [`docs/requirements.md`](docs/requirements.md) — scope and behavior
- [`docs/api.md`](docs/api.md) — CVAG contracts, timestamp handling, and proxy questions
- [`docs/architecture.md`](docs/architecture.md) — proposed simple application structure
- [`docs/implementation-plan.md`](docs/implementation-plan.md) — sequential Git commits with acceptance tests
- [`docs/pwa.md`](docs/pwa.md) — PWA paths, caching, updates, and installation checks
- [`docs/deployment.md`](docs/deployment.md) — GitHub Actions, Pages setup, production verification, and audit notes
- [`CHANGELOG.md`](CHANGELOG.md) — release notes for v1.0.0 through the prepared v1.1.2 entry
- [`docs/release-checklist.md`](docs/release-checklist.md) — final manual release checks
- [`docs/roadmap.md`](docs/roadmap.md) — post-implementation product roadmap
- [`docs/backlog.md`](docs/backlog.md) — sequenced product and technical backlog
- [`.env.example`](.env.example) — frontend API base URL example

## Project conventions

Work should be delivered as small, independently testable commits. Keep the
frontend dependency-light, preserve the distinction between server time and
the local clock, and do not add journey planning, accounts, or a persistent
backend database to the initial product.
