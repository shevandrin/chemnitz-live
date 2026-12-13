# Chemnitz Live Roadmap

This roadmap starts after the initial implementation recorded in
[`docs/implementation-plan.md`](./implementation-plan.md). It describes
planned product direction, not completed functionality. Every item remains
subject to the free-tier, privacy, and API constraints in
[`docs/backlog.md`](./backlog.md).

## v1.0.0 — Stable Release — Released

- [x] Fix the non-functional Add Favorite (+) button.
- [x] Replace transport icons with consistent monochrome letter indicators:
  `B` (Bus), `T` (Tram), `C` (City-Bahn), and `V` (unknown transport type).
- [x] Complete manual release verification.
- [x] Publish the first stable release.

Release: <https://github.com/shevandrin/chemnitz-live/releases/tag/v1.0.0>

## v1.1.0 — Personalization — Released 2026-12-05

- [x] Make the nearby station search area configurable.
- [x] Make the departure time horizon configurable.
- [x] Add a compact, collapsible settings panel accessible with one tap.
- [x] Persist the new user preferences in `localStorage`.
- [x] Allow users to expand the departure horizon for an individual station by
  30 minutes.

Release: <https://github.com/shevandrin/chemnitz-live/releases/tag/v1.1.0>

All v1.1.0 implementation and production verification checks are complete.

## v1.1.1 — Platform Grouping — Included in v1.1.2

- [x] Offer optional grouping of visible departures by the platform
  information returned by CVAG, disabled by default.
- [x] Preserve the flat chronological view when platform information is absent.
- [x] Keep unknown-platform departures separate and last when mixed data is
  present.

All 19 historical manual verification checks passed. The platform preference
work and PWA reliability hardening are included in v1.1.2. Build A and Build B
production checks, GitHub Actions validation, post-deployment artifact
validation, and the primary physical-device verification passed. Timeout
recovery and newer-worker-after-dismissal remain automated-only edge-case
coverage.

## v1.1.2 — Platform Preferences & PWA Reliability — Released 2026-12-13

- [x] Preserve optional platform grouping, disabled by default.
- [x] Preserve persistent platform grouping preferences.
- [x] Harden prompt-based PWA update lifecycle and notification deduplication.
- [x] Add dismissal, reopening, activation progress, timeout, and failure
  recovery.
- [x] Add a single guarded reload path.
- [x] Validate generated and deployed Pages artifacts.
- [x] Add bounded post-deployment smoke checks with expected-build validation.
- [x] Complete Build A and Build B production smoke verification.
- [x] Complete primary physical iPhone Safari and standalone PWA verification.

The original iPhone styling regression was not reproduced during Build A or
Build B, but its exact root cause was not established. v1.1.2 is released.

Release: <https://github.com/shevandrin/chemnitz-live/releases/tag/v1.1.2>

## v1.2.0 — Multimodal Transport — Next planned milestone

- Research available railway departure APIs.
- Evaluate free access, usage conditions, and rate limits.
- Support multiple transport data providers.
- Integrate railway departures.
- Investigate station matching and merging.

## Future Backlog

- Direction filters.
- Accurate distance calculation and sorting.
- iPhone widget feasibility.
- Live vehicle positions.

## Planning rules

- Keep the minimal LED interface and German interaction model.
- Prefer small, independently testable changes and platform APIs.
- Preserve the current API validation, cancellation, refresh, and PWA
  boundaries.
- Keep frontend hosting, API proxying, and storage within free service tiers.
- Do not infer transport classifications or API capabilities from display
  names; verify them against actual response data first.
