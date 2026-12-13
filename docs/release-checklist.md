# v1.0.0 Release Checklist

Status labels used below:

- `[x] Passed` — supported by automated, browser, or targeted production
  evidence.
- `Manual verification required` — not safely or completely verified in the
  current environment.
- `Accepted limitation — requires release owner approval` — known external or
  platform limitation that must be explicitly accepted before release.

## Automated checks

- [x] `npm ci` succeeds on Node.js 22 LTS.
- [x] `npm run test` passes.
- [x] `npm run lint` passes.
- [x] `npm run build` passes with the production Worker URL and
      `VITE_BASE_PATH=/chemnitz-live/`.
- [x] `npm audit` and `npm audit --omit=dev` results are reviewed.
- [x] No secrets, precise locations, or complete live API responses are
      committed.

## Production artifact and PWA

- [x] `dist/index.html`, `manifest.webmanifest`, `sw.js`, and all five PNG
      icons exist.
- [x] Manifest `start_url` and `scope` are `/chemnitz-live/`.
- [x] Service-worker scope and registration use the project path.
- [x] Doto 400/700 WOFF2 assets and `src/assets/fonts/OFL.txt` are present;
      fonts are precached.
- [x] `sw.js` contains no runtime caching rule or live API URL.
- [x] Installed app update uses the prompt flow and does not clear favorites
      or the persisted mode.
- [x] Update detection and `Neue Version verfügbar` notification display are
      verified in the installed iPhone PWA.
- [x] `Später` dismisses the notification without reloading the application.
- [x] Closing all controlled clients allows natural service-worker activation;
      the next launch displays the new build identifier.
- [x] `Jetzt aktualisieren` explicitly activates the waiting worker and reloads
      the application.

## Browser and responsive checks

- [x] Passed — deployed frontend at
      <https://shevandrin.github.io/chemnitz-live/>.
- [x] Passed — widths 320, 375, 390, and 430 CSS pixels have no horizontal
      scroll or clipping.
- [x] Passed — countdown readability and station/destination wrapping were
      confirmed visually by the release owner.
- [x] Passed — keyboard focus reaches the refresh control, dialog controls,
      and mode controls; visible focus styles and icon-button names are
      present in the deployed DOM.
- [x] Passed — desktop keyboard traversal and visible focus indicators across
      the complete application.
- [x] Passed — browser zoom and increased text-size behavior.
- [x] Passed — reduced-motion emulation does not introduce application motion;
      CSS includes the reduced-motion override.
- [x] Passed — deployed icon-only controls have accessible German names.
- [x] Passed — countdown updates do not continuously announce to screen
      readers.
- [x] Passed — loading, empty, stale, partial-error, and permission-denied
      states are understandable in German.

## Lifecycle and resilience

- [x] Passed — unit tests cover polling, visibility suspension, cancellation,
      partial failures, expired departures, backoff, 429, and 5xx handling.
- [x] Passed — nearby mode requests location on startup, mode switch,
      foreground return, and manual refresh, but not on each 30-second poll.
- [x] Passed — automated coverage confirms favorites mode does not require
      geolocation and loads saved stations.
- [x] Passed — hidden tabs stop polling and countdown timers.
- [x] Passed — foreground return refreshes the current mode once.
- [x] Passed — automated tests confirm partial station failures retain
      successful station data.
- [x] Passed — automated tests confirm expired departures disappear without a
      new API request.
- [x] Passed — automated tests cover network errors, 429, 5xx, and
      `Retry-After`; deployed Worker CORS exposes the relevant header.
- [x] Passed — installed iPhone PWA offline behavior was verified without
      presenting live departures as current.

## Infrastructure and release

- [x] Passed — Worker CORS allows the deployed frontend origin and omits
      `Access-Control-Allow-Origin` for an unauthorized origin.
- [x] Passed — production station and departure requests returned HTTP 200;
      unit tests cover endpoint and method restrictions.
- [x] Accepted limitation — release-owner approval covers the unverified CVAG
      usage conditions, rate limits, and long-term availability.
- [x] Passed — GitHub Pages source is set to GitHub Actions in repository
      settings.
- [x] Passed — CI run `47539879089` completed successfully on `main`; the
      deployed site loaded the Worker station catalog.
- [x] Passed — production smoke requests reached the deployed Worker.
- [x] Passed — current successful deployment commit is identified in
      `docs/deployment.md`.
- [x] Passed — the release owner approved the v1.0.0 release and accepted the
      documented external API and development-tooling risks. The GitHub
      Release has been published.

## Publication status

v1.0.0 has been officially published:

<https://github.com/shevandrin/chemnitz-live/releases/tag/v1.0.0>

The deployed frontend and API proxy remain:

- <https://shevandrin.github.io/chemnitz-live/>
- <https://chemnitz-live-api.shevandrin.workers.dev>

The release checklist is complete. Future work continues under the v1.1.0
Personalization milestone in [`docs/roadmap.md`](roadmap.md).

## Current release decision

Automated checks, production artifact validation, targeted production smoke
checks, all CL-102 manual verification, and the CL-104/CL-115 installed
iPhone PWA verification are complete. The release owner accepted the
documented external risks. v1.0.0 is released; the documented CVAG API risks
and development-tooling audit findings remain applicable after publication.

## v1.1.0 Personalization regression checklist

The following implementation milestones were manually verified before Commit 8:

- [x] Commit 5 settings-panel verification: 13/13 checks passed.
- [x] Commit 6 settings-lifecycle verification: 20/20 checks passed.
- [x] Commit 7 per-station expansion verification: 22/22 checks passed.

Final release-owner checks for v1.1.0 were completed in production:

- [x] Run `npm ci`, `npm run test`, `npm run lint`, and `npm run build` in a
      Node.js 22 environment.
- [x] Verify settings restoration, reset, and independent favorites/mode
      persistence after reload and PWA update.
- [x] Verify automatic and manual nearby search request counts with live
      Worker access, without load testing CVAG.
- [x] Verify all four global horizons and per-station expansion boundaries on
      narrow mobile layouts.
- [x] Verify keyboard, screen-reader, zoom, reduced-motion, and 320–430px
      responsive behavior after the final production build.
- [x] Verify background suspension, foreground refresh, partial failures,
      cancellation, and backoff recovery.

Production verification: all 13 release checks passed, including installed
iPhone PWA update behavior, settings persistence, preservation of existing
favorites and selected mode, and offline startup.

Known limitations remain: CVAG does not document usage conditions or rate
limits, station coordinates are unavailable, and configured horizons do not
guarantee that CVAG returns departures for the complete period. The release
owner accepted these limitations before publication.

Current status: v1.1.0 was published on 2026-12-05.

GitHub Release: <https://github.com/shevandrin/chemnitz-live/releases/tag/v1.1.0>

## v1.1.1 Platform Grouping verification record

- [x] Platform grouping was manually verified with all 19 checks passing.
- [x] Stations without platform information retain the flat chronological
      layout.
- [x] Mixed known and unknown platform values are grouped correctly, with the
      unknown-platform group last.
- [x] Horizon filtering and station-wide expansion remain compatible with
      grouping.
- [x] Platform grouping does not introduce additional API requests or require
      Worker redeployment.
- [x] Run final `npm run test`, `npm run lint`, and `npm run build` in a
      Node.js 22 environment.
- [x] Run `npm run verify:pages-artifact` against the generated production
      artifact.
- [x] Review `npm audit` and `npm audit --omit=dev` results; no production
      vulnerabilities were reported and the existing build-tool findings remain
      documented.

## v1.1.1 PWA reliability verification

### Automated lifecycle coverage

- [x] Startup and foreground update checks remain throttled.
- [x] Overlapping update checks are rejected.
- [x] Repeated waiting events for the same worker are deduplicated.
- [x] Early waiting callbacks are retained until registration is available.
- [x] Dismissal and reopening are covered.
- [x] A newer worker is announced after an earlier worker is dismissed.
- [x] Duplicate activation requests are rejected.
- [x] Duplicate reload callbacks result in one reload request.
- [x] Activation timeout is bounded and recoverable.
- [x] Update-check and activation-request failures are recoverable.
- [x] Redundant workers enter a recoverable failure state.
- [x] Lifecycle listeners and timers are cleaned up.

### Deployment integrity coverage

- [x] Required generated assets are checked for existence and non-zero size.
- [x] HTML, CSS, JavaScript, fonts, icons, manifest, service-worker, and
      precache references are validated.
- [x] Deployed MIME types are validated.
- [x] Deployed content is compared with the generated artifact using SHA-256
      where the artifact is available.
- [x] Expected build identifiers prevent older cached deployments from passing.
- [x] Bounded request timeouts and retries are configured.
- [x] Independent `curl` probes reject zero-byte responses.
- [ ] Post-deployment smoke check passes for a newly deployed build; this
      historical record is retained for continuity.

### Manual production verification

- [ ] Complete a Build A → Build B transition in iPhone Safari.
- [ ] Complete a Build A → Build B transition in the installed standalone PWA.
- [ ] Verify foreground, background, and terminated/relaunched states.
- [ ] Verify `Später`, `Update anzeigen`, and `Jetzt aktualisieren`.
- [ ] Verify timeout and failure recovery without clearing storage.
- [ ] Verify one authoritative reload only.
- [ ] Verify offline startup and that cached departures are not presented as
      current.
- [ ] Verify favorites, monitor mode, personalization settings, and platform
      grouping remain unchanged.
- [ ] Verify dark amber styling and Doto fonts after relaunch.

The original black-and-white styling regression remains unresolved until the
physical iPhone checks above are explicitly confirmed by the release owner.

The v1.1.1 platform-grouping verification record is preserved and its work is
included in the published v1.1.2 release. v1.1.1 was not published separately.
CVAG platform availability remains incomplete and station-dependent; missing
platform values are never inferred.

## v1.1.2 Platform Preferences & PWA Reliability release checklist

### Automated verification

- [x] `npm run lint` passes.
- [x] `npm run test` passes with 133 tests across 20 files.
- [x] `npm run build` passes and the generated production build contains
      version `1.1.2`.
- [x] `npm run verify:pages-artifact -- --expected-build-id local` passes.
- [x] Remote Pages artifact validation passes against a locally served
      production artifact, including MIME, SHA-256, and expected-build checks.
- [x] `npm audit --omit=dev` reports no production vulnerabilities.
- [x] Full `npm audit` is reviewed; four moderate build-toolchain findings
      remain documented and no forced fix is applied.

### Release scope

- [x] Optional platform grouping remains disabled by default.
- [x] Persistent platform grouping preference is preserved.
- [x] Prompt-based PWA lifecycle hardening is included.
- [x] Build artifact integrity validation is included.
- [x] Post-deployment smoke checks are included in the workflow.
- [x] Version remains `1.1.2`.
- [x] v1.2.0 remains the next planned feature release.

### Confirmed production and physical-device verification

- [x] Build A passes all 9 production checks.
- [x] Build B passes all 18 production checks.
- [x] GitHub Actions and post-deployment artifact validation pass.
- [x] iPhone Safari and standalone PWA foreground, background, and terminated
      application paths are verified.
- [x] Notification deduplication, dismissal, reopening, activation, and the
      single reload path are verified on iPhone.
- [x] Offline startup and preservation of favorites, monitor mode,
      personalization settings, and platform grouping are verified.
- [x] Dark amber styling and Doto fonts remain present after update and
      standalone-PWA relaunch.

### Residual edge-case coverage

- [x] Activation timeout recovery has focused automated coverage.
- [x] Newer-worker detection after dismissal has focused automated coverage.
- [ ] Those two edge cases have not been independently forced on a physical
      iPhone; this is not a release blocker under the current acceptance
      criteria because the normal two-build production transition and primary
      iPhone update paths passed.

The original black-and-white iPhone styling regression was not reproduced in
Build A or Build B, but its exact root cause was not established. v1.1.2 was
published on 2026-12-13.

### Release recommendation

**GO — published after final release-owner approval.** The confirmed
production, physical-device, automated, data-preservation, offline, and visual
checks satisfy the current release acceptance criteria. Do not treat the
styling non-reproduction as a root-cause resolution, and retain the two
automated-only edge cases in post-release regression coverage. Release:
<https://github.com/shevandrin/chemnitz-live/releases/tag/v1.1.2>

