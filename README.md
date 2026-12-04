# Chemnitz Live

Chemnitz Live is a lightweight, mobile-first PWA for checking real-time public
transport departures in Chemnitz. It is a personal departure monitor, not a
journey planner: open it, see useful departures, and close it.

The initial frontend will be hosted on GitHub Pages. If direct browser access
to CVAG is blocked by CORS, a separately deployed Cloudflare Worker with its
own HTTPS URL will proxy only the required read-only requests. The frontend
selects that URL through `VITE_API_BASE_URL`.

## Current status

The repository contains the React application shell, CVAG transport boundary,
nearby and favorites flows, refresh lifecycle, and installable PWA metadata.
The product requirements, technical investigation, architecture, and
incremental delivery plan are in the [`docs/`](docs/) directory.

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
- [`.env.example`](.env.example) — frontend API base URL example

## Project conventions

Work should be delivered as small, independently testable commits. Keep the
frontend dependency-light, preserve the distinction between server time and
the local clock, and do not add journey planning, accounts, or a persistent
backend database to the initial product.
