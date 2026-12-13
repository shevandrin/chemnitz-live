# Chemnitz Live Backlog

Status values are `Ready`, `Planned`, `Blocked`, `In progress`, `Pending verification`, and
`Completed`.
The initial implementation history remains in
[`docs/implementation-plan.md`](./implementation-plan.md); this file tracks
follow-up work after that plan.

## Cross-cutting constraints

- CVAG currently does not provide station coordinates. The application must
  not calculate or display fictional distances or distance-based ordering.
- The available CVAG departure horizon must be treated as availability data,
  not a guaranteed provider limit. The client must display only departures
  returned by the API and must not assume that a longer configured range
  guarantees additional data.
- Transport type classification must be based on verified API responses. The
  `B`, `T`, `C`, and `V` indicators must not be assigned from unsupported
  assumptions about line names.
- CVAG usage conditions and rate limits remain unconfirmed. Keep requests
  conservative and document any new provider evidence before increasing the
  request budget.
- Preserve the minimal LED interface; avoid decorative or settings-heavy UI
  that obscures the next departures.
- Maintain free infrastructure: GitHub Pages, the existing Cloudflare Worker,
  browser `localStorage`, and other free-tier-compatible services only.

## v1.0.0 — Stable Release

### CL-100 — Repair Add Favorite action

- Category: Bug fix / Favorites
- Description: Investigate and fix the non-functional `+` Add Favorite action
  in the favorites flow. Preserve station IDs, display names, duplicate
  prevention, and localStorage validation.
- Priority: Critical
- Target version: v1.0.0
- Acceptance criteria:
  - The `+` control opens the station picker and is keyboard/touch usable.
  - Selecting a station adds it exactly once to favorites.
  - The favorite is persisted with `id` and `displayName`.
  - Existing nearby star toggles and removal behavior still work.
  - A focused regression test covers the previously failing interaction.
- Technical dependencies: Existing `StationPicker`, storage adapter, and
  favorite-mode loading; no new dependency.
- Status: Completed

### CL-104 — Investigate iOS PWA update delay

- Category: PWA / Release engineering
- Description: Investigate the observed delay between a successful frontend
  deployment and the updated application becoming available in iPhone Safari
  and the installed iPhone PWA. Manual verification confirmed that the update
  eventually arrived without reinstalling the application, but the observation
  does not establish a root cause.
- Priority: High
- Target version: v1.0.0
- Acceptance criteria:
  - Update availability is tested on iPhone Safari and the installed PWA after
    representative frontend deployments.
  - Service-worker registration, update checks, prompt flow, and GitHub Pages
    caching behavior are reviewed using observable evidence.
  - Any identified cause and mitigation are documented, or the remaining
    uncertainty is explicitly recorded without speculation.
  - Favorites and other localStorage data remain intact during updates.
- Technical dependencies: Deployed GitHub Pages frontend, iPhone/Safari,
  installed PWA, browser developer tools, and `docs/pwa.md`.
- Latest verification:
  - Update detection and the `Neue Version verfügbar` notification were
    observed in the installed iPhone PWA.
  - Selecting `Später` dismissed the notification without reloading the
    application, and the build identifier remained unchanged.
  - After all controlled clients were closed through the iOS app switcher, the
    next launch displayed the new build identifier. This is consistent with
    natural service-worker activation after controlled clients close.
  - The new build identifier matched the deployed commit. Favorites, selected
    mode, and offline functionality were preserved.
  - Explicit activation through `Jetzt aktualisieren` successfully updated the
    application.
  - The original update delay has no confirmed root cause.
- Status: Completed

### CL-101 — Replace transport icons with letter indicators

- Category: Accessibility / UI consistency
- Description: Replace platform-dependent transport emoji with monochrome
  letter indicators: `B` for Bus, `T` for Tram, `C` for City-Bahn, and `V`
  for unknown transport type. Keep accessible text alternatives.
- Priority: High
- Target version: v1.0.0
- Acceptance criteria:
  - Indicators render consistently on iOS, Android, and desktop browsers.
  - Classification is based only on verified CVAG `serviceType` values.
  - Unknown values render as `V` and remain explicitly labeled.
  - Confirmed real-time and unconfirmed scheduled timing remain distinct.
  - Existing departure and accessibility tests are updated.
- Technical dependencies: CVAG response mapping and `DepartureRow` rendering;
  current API evidence must be reviewed before adding City-Bahn mapping.
- Status: Completed

### CL-102 — Complete manual release verification

- Category: Release / Quality
- Description: Execute the mobile, desktop, PWA, accessibility, offline,
  lifecycle, CORS, and production smoke checks in the release checklist.
- Priority: High
- Target version: v1.0.0
- Acceptance criteria:
  - Checks at 320, 375, 390, and 430 CSS pixels pass without horizontal
    overflow.
  - iPhone installation, VoiceOver, focus, stale-data, and offline behavior
    are recorded.
  - Production frontend and Worker CORS behavior are verified.
  - Any remaining limitation is documented before release approval.
- Technical dependencies: Deployed GitHub Pages frontend, deployed Worker,
  iPhone/Safari, desktop browser, and `docs/release-checklist.md`.
- Latest evidence: Automated checks, deployed frontend/Worker smoke requests,
  responsive overflow checks at 320/375/390/430 CSS pixels, keyboard focus
  smoke checks, accessible icon-button names, reduced-motion emulation,
  browser zoom, screen-reader verification, complete keyboard navigation,
  lifecycle checks, repository-settings verification, and CL-104/CL-115
  iPhone PWA verification passed. The release owner accepted the documented
  CVAG and development-tooling risks.
- Status: Completed

### CL-103 — Publish first stable release

- Category: Release management
- Description: Create the first stable v1.0.0 release after CL-100 through
  CL-102 are complete and explicitly approved.
- Priority: High
- Target version: v1.0.0
- Acceptance criteria:
  - The release checklist is complete and the CI workflow is green on `main`.
  - `package.json` and `package-lock.json` report `1.0.0`.
  - A Git tag and GitHub Release are created only after user approval.
  - The deployed frontend and API proxy URLs are recorded in the release
    notes.
- Technical dependencies: CL-100, CL-101, CL-102, GitHub Pages, Cloudflare
  Worker, and release approval.
- Release: <https://github.com/shevandrin/chemnitz-live/releases/tag/v1.0.0>
- Status: Completed

### CL-115 — Display application version and build identifier

- Category: Diagnostics / Release transparency
- Description: Provide a compact, accessible way to view the application
  version and build identifier for troubleshooting deployed PWA updates.
- Priority: Low
- Target version: v1.0.0
- Acceptance criteria:
  - The displayed version and build identifier are generated from release
    build metadata rather than maintained as unrelated UI constants.
  - The information is available in the minimal LED interface without
    obscuring departure data.
  - Missing or development-only build metadata has a clear fallback.
  - No sensitive deployment information is exposed.
- Technical dependencies: Release/versioning convention, CI build metadata,
  PWA update investigation (CL-104), and accessible UI placement.
- Status: Completed

## v1.1.0 — Personalization

Released on 2026-12-05. CL-110 through CL-114 remain Completed following
production verification.

### CL-110 — Configurable nearby search area

- Category: Personalization / Nearby search
- Description: Allow users to choose the nearby search distance while keeping
  bounded, validated bounding boxes.
- Priority: Medium
- Target version: v1.1.0
- Acceptance criteria:
  - Automatic mode remains the default and searches 300 m, then 500 m, then
    1000 m after successful empty responses only.
  - Manual mode searches exactly once using the validated 100–1000 m radius
    and never expands automatically.
  - User-selected values are validated and do not exceed Worker limits.
  - No station coordinates or fictional distances are displayed.
  - Preference restoration does not request geolocation unnecessarily.
- Technical dependencies: Bounding-box utilities, Worker maximum extent,
  localStorage preference schema, and manual API verification.
- Commit 3 implementation: Nearby search now accepts the validated search mode
  and radius while preserving the previous automatic default. Application
  integration and lifecycle verification remain outstanding.
- Commit 6 implementation: Settings are restored and persisted through the
  versioned storage helper and are applied to nearby search. Automatic mode
  retains bounded expansion; manual mode performs one debounced search using
  the selected radius.
- Verification: Commit 6 manual verification passed all 20 checks; Commit 8
  regression review found no additional defect.
- Status: Completed

### CL-111 — Configurable departure horizon

- Category: Personalization / Departure display
- Description: Let users choose a 15-, 30-, 45-, or 60-minute departure
  horizon after the CVAG response investigation, while treating longer data
  availability as conditional.
- Priority: Medium
- Target version: v1.1.0
- Acceptance criteria:
  - The supported display values are 15, 30, 45, and 60 minutes, with 30
    minutes as the default.
  - The client displays only returned departures and never claims that the
    configured period is guaranteed by CVAG.
  - Filtering, sorting, countdowns, and stale-data handling remain correct.
  - The default 30-minute horizon remains available.
- Technical dependencies: CVAG investigation, Worker validation, domain time
  utilities, and request-budget review.
- Commit 1 investigation (2026-12-05): One targeted request each for
  `CAG-131` (Zentralhaltestelle), `CAG-75` (Roter Turm), `CAG-18`
  (Tschaikowskistr.), and `CAG-732` (Wüstenbrand, Kühlhaus) observed future
  data through approximately 35–58 minutes. Counts did not increase after
  60 minutes, so 90-minute coverage is not verified. See the detailed sample
  in [`docs/api.md`](./api.md).
- Commit 4 implementation: The loader retains validated future departures in
  memory through 90 minutes while preserving the existing 30-minute display
  list. Application integration and verification remain outstanding.
- Commit 6 implementation: The selected 15-, 30-, 45-, or 60-minute horizon
  now filters retained departures locally in both monitor modes without extra
  API requests.
- Verification: Commit 6 manual verification passed all 20 checks; Commit 8
  regression review found no additional defect.
- Status: Completed

### CL-112 — Compact settings panel

- Category: UI / Accessibility
- Description: Add a one-tap, compact collapsible settings panel for the
  supported personalization controls.
- Priority: Medium
- Target version: v1.1.0
- Acceptance criteria:
  - The panel preserves the minimal LED interface and does not obscure
    departures.
  - It is keyboard and screen-reader accessible with a clear expanded state.
  - Controls have German labels, visible focus, and at least 44px targets.
  - Opening settings does not trigger API requests by itself.
- Technical dependencies: CL-110, CL-111, existing mode UI, and accessibility
  patterns.
- Commit 5 implementation: Added a standalone controlled settings panel with
  German labels, native controls, conditional manual-radius visibility,
  keyboard-operable Escape closing, and no API side effects. Persistence and
  lifecycle integration remain outstanding.
- Commit 6 implementation: The panel is connected to the persisted settings
  state while keeping its expanded state presentation-only. Network effects
  are owned by the application lifecycle rather than the panel.
- Verification: Commit 5 manual verification passed all 13 checks; Commit 6
  manual verification passed all 20 checks; Commit 8 accessibility review
  found no additional defect.
- Status: Completed

### CL-113 — Persist personalization preferences

- Category: Persistence
- Description: Extend the versioned localStorage adapter for validated search
  area and horizon preferences.
- Priority: Medium
- Target version: v1.1.0
- Acceptance criteria:
  - Valid preferences survive reload and PWA updates.
  - Missing, malformed, or unavailable storage falls back safely.
  - No coordinates, API responses, or sensitive data are persisted.
  - Schema migration remains backward compatible with favorites and mode.
- Technical dependencies: Existing storage adapter, CL-110, CL-111, and
  migration tests.
- Commit 6 implementation: Application startup restores validated settings and
  later changes are persisted without affecting favorites, monitor mode,
  coordinates, or departure data.
- Verification: Commit 6 manual verification passed all 20 checks; Commit 8
  regression review found no additional defect.
- Status: Completed

### CL-114 — Per-station horizon expansion

- Category: Departure display / Personalization
- Description: Allow an individual station to expand its display horizon by
  30 minutes without changing the global default, up to a maximum effective
  horizon of 90 minutes.
- Priority: Medium
- Target version: v1.1.0
- Acceptance criteria:
  - The action is available per station and has an accessible state.
  - The control is shown only when additional returned departures are
    available within the extended horizon.
  - Expanding or collapsing does not trigger an API request.
  - Only supported API data is displayed; no fabricated departures appear.
  - Request budget and refresh behavior remain bounded.
  - Expansion can be reset and does not affect other stations.
- Technical dependencies: CL-111, station-group state, documented API
  availability limitations, and refresh budget review.
- Commit 1 investigation (2026-12-05): The endpoint sample did not establish
  a guaranteed response horizon. Implementation may proceed by displaying only
  returned data and keeping expansion request-free.
- Commit 7 implementation: Added ephemeral station-ID expansion controls in
  Nearby and Favorites modes. Expanded groups use retained departures locally,
  cap the effective horizon at 90 minutes, and reset only for mode or station
  membership changes.
- Verification: Commit 7 manual verification passed all 22 checks; Commit 8
  regression review found no additional defect.
- Status: Completed

## v1.1.1 — Platform Grouping

### CL-116 — Group departures by platform

- Category: Departure display / Data quality
- Description: Offer optional grouping of visible station departures by the
  platform value returned by CVAG while preserving the default flat list when
  the option is disabled or platform data is unavailable.
- Priority: Medium
- Target version: v1.1.1
- Acceptance criteria:
  - Grouping operates on already-filtered visible departures and does not make
    API requests or mutate retained departure data.
  - Missing platform values are placed in a separate final group only when at
    least one valid platform is present.
  - Platform identifiers are trimmed, preserved when unfamiliar, and sorted
    naturally; departures remain chronological within each group.
  - Every visible departure appears exactly once and no empty groups are
    created.
  - The option is persisted, disabled by default, and does not trigger an API
    request when changed.
- Technical dependencies: Existing normalized `Departure.platform` field,
  departure filtering, and future departure-board UI integration.
- Verification: Commit 3 manual verification passed all 19 checks. Platform
  availability remains incomplete and station-dependent; missing values are
  never inferred.
- Status: Completed

### CL-117 — Harden PWA updates and deployment integrity

- Category: PWA / Release engineering
- Description: Harden the prompt-based service-worker update lifecycle and
  validate that GitHub Pages serves the exact generated frontend artifact.
  Preserve the existing update strategy, local preferences, API behavior, and
  platform grouping behavior.
- Priority: High
- Target version: v1.1.1
- Acceptance criteria:
  - Generated HTML, CSS, JavaScript, fonts, icons, manifest, service-worker,
    and precache references are checked for presence, non-zero size, and
    appropriate MIME types where deployed.
  - Deployed referenced assets are compared with the generated artifact using
    SHA-256 where feasible.
  - Bounded, timeout-protected post-deployment probes reject stale builds,
    zero-byte responses, and HTML error pages returned for static assets.
  - Startup and foreground update checks do not overlap.
  - Waiting workers are deduplicated by worker generation, dismissed updates
    can be reopened, and newer workers are announced.
  - Activation timeout, redundant workers, update failures, and delayed
    activation remain recoverable.
  - The plugin's reload callback is the sole authoritative reload path.
  - Favorites, monitor mode, personalization settings, and platform grouping
    remain unchanged.
  - Physical Safari and standalone PWA verification is completed before the
    release checklist is marked complete.
- Technical dependencies: Existing `vite-plugin-pwa` prompt integration,
  GitHub Pages deployment workflow, Node.js built-ins, and physical iPhone
  verification.
- Implementation: Commit 1 added generated-artifact and post-deployment
  validation. Commit 2 added explicit update lifecycle states, recovery,
  bounded activation timeout, compact reopening control, and focused tests.
- Verification: Build A passed all 9 production checks and Build B passed all
  18 production checks. GitHub Actions and post-deployment artifact
  validation passed. iPhone verification confirmed notification
  deduplication, dismissal, reopening, activation, reload handling, offline
  startup, preference preservation, platform grouping preservation, and
  dark amber/Doto styling after standalone-PWA relaunch. Activation-timeout
  recovery and newer-worker detection after dismissal have automated coverage
  but were not independently forced on a physical iPhone.
- Styling regression result: The original black-and-white regression was not
  reproduced during Build A or Build B. Its exact root cause was not
  established; this is not a root-cause or permanent-resolution claim.
- Status: Completed

CL-117 and all v1.1.2 release-scope backlog work are completed. The v1.1.2
release was published on 2026-12-13:
<https://github.com/shevandrin/chemnitz-live/releases/tag/v1.1.2>

## v1.2.0 — Multimodal Transport

### CL-120 — Research railway departure APIs

- Category: Research / Multimodal transport
- Description: Identify railway departure APIs suitable for Chemnitz and
  document their coverage, data fields, licensing, and reliability.
- Priority: Medium
- Target version: v1.2.0
- Acceptance criteria:
  - At least the relevant free or free-tier providers are compared.
  - Official terms, rate limits, authentication, and CORS behavior are cited.
  - No provider is integrated before the evidence is reviewed.
- Technical dependencies: External provider documentation and legal/usage
  review.
- Status: Planned

### CL-121 — Evaluate provider cost and usage conditions

- Category: Research / Infrastructure
- Description: Confirm that candidate railway providers fit the free-tier,
  privacy, request-budget, and maintenance constraints.
- Priority: High
- Target version: v1.2.0
- Acceptance criteria:
  - Costs, quotas, rate limits, and attribution requirements are documented.
  - A provider decision includes a fallback or explicit no-go outcome.
  - No paid infrastructure is introduced without a scope change.
- Technical dependencies: CL-120 and current CVAG risk documentation.
- Status: Planned

### CL-122 — Add provider abstraction

- Category: Architecture / Multimodal transport
- Description: Add a small provider boundary that can combine validated CVAG
  and railway departures without exposing raw provider responses to the UI.
- Priority: Medium
- Target version: v1.2.0
- Acceptance criteria:
  - Existing CVAG behavior and request budget do not regress.
  - Each provider has independent validation, errors, and cancellation.
  - The architecture remains dependency-light and testable.
- Technical dependencies: CL-120, CL-121, verified provider contracts, and
  domain model review.
- Status: Planned

### CL-123 — Integrate railway departures

- Category: Multimodal transport
- Description: Display validated railway departures alongside relevant CVAG
  departures.
- Priority: Medium
- Target version: v1.2.0
- Acceptance criteria:
  - Railway departures identify their provider and transport type.
  - Partial railway-provider failures do not hide CVAG departures.
  - Timing, stale-data, and accessibility rules match the existing monitor.
  - Provider usage remains within documented free-tier limits.
- Technical dependencies: CL-122, verified railway API, station matching,
  and manual production verification.
- Status: Planned

### CL-124 — Investigate station matching and merging

- Category: Data quality / Multimodal transport
- Description: Determine how CVAG stations and railway stations can be
  matched without coordinates or an authoritative shared identifier.
- Priority: High
- Target version: v1.2.0
- Acceptance criteria:
  - Matching confidence and unresolved cases are documented.
  - No station groups are merged on ambiguous names alone.
  - Users can understand provider and station identity in the UI.
- Technical dependencies: CL-120, provider station data, and the known CVAG
  lack of coordinates.
- Status: Blocked

## Future backlog

### CL-200 — Direction filters

- Category: Filtering
- Description: Let users filter departures by destination direction.
- Priority: Low
- Target version: Future
- Acceptance criteria: Direction data is verified, filtering is reversible and
  accessible, and unfiltered behavior remains the default.
- Technical dependencies: Verified API direction semantics and UI design that
  preserves the minimal LED interface.
- Status: Planned

### CL-201 — Accurate distance calculation and sorting

- Category: Nearby search / Data quality
- Description: Add distance-aware ordering only if reliable station
  coordinates become available.
- Priority: Low
- Target version: Future
- Acceptance criteria: Coordinates come from a verified source, distance is
  calculated transparently, and missing coordinates never produce fictional
  values.
- Technical dependencies: CVAG or another authoritative coordinate source;
  currently blocked because CVAG provides no station coordinates.
- Status: Blocked

### CL-202 — Investigate iPhone widget feasibility

- Category: Platform research
- Description: Evaluate whether a widget can be supported without paid
  infrastructure, authentication, or an inappropriate persistent backend.
- Priority: Low
- Target version: Future
- Acceptance criteria: A feasibility report covers platform APIs, refresh
  limits, privacy, hosting, and maintenance cost before implementation.
- Technical dependencies: iOS platform research and current free-infrastructure
  constraint.
- Status: Planned

### CL-203 — Live vehicle positions

- Category: Real-time transport
- Description: Investigate and, only if supported by a verified provider,
  display live vehicle positions.
- Priority: Low
- Target version: Future
- Acceptance criteria: Vehicle data source, update rate, usage conditions,
  privacy impact, and UI scope are approved before implementation.
- Technical dependencies: Verified CVAG/provider vehicle-position API and
  request-budget review.
- Status: Blocked
