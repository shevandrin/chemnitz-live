# Contribution guidance

## Scope

Chemnitz Live is a single-page departure monitor for Chemnitz public
transport. Keep the initial product focused on nearby stations, favorites,
real-time departures, refresh behavior, and installability as a PWA.

Do not introduce journey planning, user accounts, authentication, a persistent
backend database, or paid infrastructure unless the product scope is changed
explicitly.

## Language Conventions

- Source code, identifiers, and code comments must be in English.
- Project documentation must be in English.
- GitHub Issues, Pull Requests, commit messages, changelogs, and release notes
  must be in English.
- Implementation reports, audit reports, and Codex responses must be in
  English.
- User-facing application text must remain in German.

## Working style

- Make one logically complete change per Git commit.
- Keep commits independently buildable and testable where practical.
- Prefer platform APIs and small local modules over new dependencies.
- Keep all user-facing text in German.
- Treat CVAG data as external and unreliable: validate response shapes and
  surface useful error states.
- Store only non-sensitive preferences locally. Never log location data or
  full API responses unnecessarily.

## Checks

Before a commit, run:

```bash
npm run lint
npm run build
```

When a test runner is introduced, run the focused tests for the changed module
as well as the full project checks. For UI or PWA changes, manually verify a
narrow mobile viewport and a production preview build.

For release preparation, also run `npm audit` and `npm audit --omit=dev`,
record unresolved external API risks, and complete the manual checks in
`docs/release-checklist.md`. Do not create a tag or publish a release without
explicit user approval.

## Architecture boundaries

- UI components render state and emit user actions.
- Domain modules own station/departure types, time calculations, sorting, and
  refresh state.
- API modules own HTTP requests and response validation; components should not
  know CVAG URL details.
- Browser persistence is limited to versioned localStorage helpers.
- The frontend API base URL must be configured through `VITE_API_BASE_URL`.
  It may point directly to CVAG during investigation or to a separately
  deployed Cloudflare Worker in production; do not assume same-origin routing.
- The Worker, if used, is a narrowly scoped HTTPS API: allow only the required
  CVAG station and departure endpoint families, validate station IDs and
  bounding-box parameters, support only required HTTP methods, and configure
  CORS for the production frontend origin and local development. CORS is not
  an access-control boundary for non-browser clients.

See [`docs/architecture.md`](docs/architecture.md) and
[`docs/implementation-plan.md`](docs/implementation-plan.md) before adding a
new module or dependency. Use [`docs/roadmap.md`](docs/roadmap.md) for
version targets and [`docs/backlog.md`](docs/backlog.md) for scoped follow-up
work. Keep [`docs/implementation-plan.md`](docs/implementation-plan.md) as the
historical record of the initial implementation.
