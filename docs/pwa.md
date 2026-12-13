# PWA behavior

## Build and paths

The Vite configuration uses `/chemnitz-live/` as the default base path for
GitHub Pages production builds. Local development uses `/`. A different path
can be selected with `VITE_BASE_PATH=/my-path/`. The manifest, service worker,
and static icons use the same path.

The API address is independent of this setting and is configured with
`VITE_API_BASE_URL`.

## Manifest and icons

The manifest is generated with `vite-plugin-pwa`. It uses the name `Chemnitz
Live`, language `de`, standalone display mode, and the approved amber
dot-matrix tram artwork. The PNG files are:

- `public/favicon.png` — 32 × 32 pixels
- `public/icons/apple-touch-icon.png` — 180 × 180 pixels
- `public/icons/icon-192.png` — 192 × 192 pixels
- `public/icons/icon-512.png` — 512 × 512 pixels
- `public/icons/icon-maskable.png` — 512 × 512 pixels, declared as `maskable`

The maskable icon keeps the tram artwork within the central safe area. The
artwork is not official CVAG branding. An obsolete unreferenced SVG transport
motif was removed.

## Caching

The generated service worker precaches only the static application shell and
static assets produced during the build. There is no runtime caching rule, so
responses from the CVAG API and Cloudflare Worker are not cached by the service
worker.

The locally bundled Doto WOFF2 files for weights 400 and 700 are static assets
and are also precached. The license is stored in
`src/assets/fonts/OFL.txt`.

## Update lifecycle

Updates retain the safe `prompt` strategy. A new service-worker release is not
activated without user action while departures are being viewed. The installed
`vite-plugin-pwa` 2.0.0 registration supports `onNeedRefresh`,
`onRegisteredSW`, `onRegisterError`, and `onNeedReload`; the application uses
those callbacks without replacing the plugin or registering a second worker.

The application tracks these states:

- `idle` — no update operation is active.
- `checking` — one foreground or startup update check is running.
- `available` — a waiting worker is ready for user confirmation.
- `dismissed` — the current waiting worker was deferred in this session.
- `activating` — the user requested activation and a bounded timer is running.
- `reload-pending` — the worker controls the page and the one reload path has
  been requested.
- `failed` — checking or activation failed, with a recoverable retry path.

### Checking and waiting

The active registration is checked at startup and when the page returns to the
foreground. Checks are throttled to once per 60 seconds and overlapping checks
are ignored. Checks never activate a waiting worker or reload the page.

When `onNeedRefresh` reports a waiting worker, the application records that
worker object as the update generation. Repeated waiting events for the same
worker do not create a second notification. A callback that arrives before the
registration callback is retained until the registration is available.

A genuinely newer waiting worker is treated as a new generation and is
announced even if the previous worker was dismissed.

### Dismissal and reopening

The notification uses the German controls `Jetzt aktualisieren` and `Später`.
`Später` does not remove or activate the waiting worker and does not write any
state to `localStorage`. It suppresses the prominent notification for that
worker during the current running session.

When dismissed, a compact `Update anzeigen` control appears beside the version
and build identifier in the footer. Selecting it restores the update notice.

### Activation, timeout, and reload

Selecting `Jetzt aktualisieren` enters `activating`, disables duplicate
activation actions, and calls the existing `updateServiceWorker(true)` API.
With prompt mode, the installed plugin sends `SKIP_WAITING` to the waiting
worker.

Activation has a 15-second timeout. If activation does not produce the plugin's
`onNeedReload` callback in that period, the application enters `failed` and
offers a retry. A rejected update request, a redundant waiting worker, or a
missing waiting worker also produces a recoverable German failure state.

The plugin's `onNeedReload` callback is the sole authoritative reload path.
The application guards it so delayed or repeated `controlling` events can cause
at most one reload. It does not add a competing `controllerchange` reload
handler.

Registration and worker listeners, activation timers, and lifecycle callbacks
are cleaned up when the application lifecycle is disposed.

### Observed iOS update delay

Manual verification showed that the installed iPhone PWA adopted a published
frontend update only after a delay. The update eventually became available
without reinstalling the application. This observation does not establish a
specific cause or determine whether the service worker, browser cache, GitHub
Pages, or iOS update behavior was the determining factor.

The current implementation adds explicit startup and foreground checks and a
visible waiting-worker prompt. iOS standalone PWAs may still defer lifecycle
events or network checks while suspended; this remains a platform limitation
until verified through repeated deployments on the target iOS versions.

The following verification record is historical CL-104 evidence and is
preserved unchanged as historical evidence: update detection and display of
the `Neue Version verfügbar` notification were observed in the installed
iPhone PWA. Selecting `Später` dismissed the notification without reloading the
application, and the build identifier remained unchanged. After the
application was completely closed through the iOS app switcher, the next launch
displayed the new build identifier. This was consistent with natural
service-worker activation after all controlled clients had closed.

The historical record also reported that the new build identifier matched the
deployed commit, favorites, selected mode, and offline functionality were
preserved, and explicit activation through `Jetzt aktualisieren` succeeded.
That record does not constitute verification of the newer lifecycle hardening
or the original styling regression.

The app can open offline after a successful online visit. Favorites and the
last selected mode continue to come from `localStorage`. Service-worker
updates do not clear these preferences; the application continues to use
versioned keys and validates values when reading them. Live departures are not
presented as current while offline; existing network and error states remain
authoritative.

## Application version and build identifier

The application displays its version and build identifier discreetly at the
bottom of the interface. The version is read from `package.json`. Production
builds in GitHub Actions use the first seven characters of `GITHUB_SHA`, so
deployments from different commits receive different identifiers without
manual UI changes. Local development and builds without commit metadata use
`local` as the fallback identifier.

This metadata is compile-time configuration only. It does not change the PWA
update strategy, static asset precaching, offline shell behavior, or persisted
favorites and mode preferences.

## Two-build production verification

Use two distinct production builds, Build A and Build B. Do not clear browser
storage or unregister the service worker.

1. Deploy and verify Build A. Record its seven-character build identifier.
2. Record at least one favorite, the selected monitor mode, and all relevant
   personalization settings.
3. Open Build A in Safari and in the installed standalone PWA.
4. Deploy Build B through the validated GitHub Pages workflow.
5. Confirm the post-deployment smoke check validates Build B's expected build
   identifier, MIME types, non-empty bodies, precache references, and SHA-256
   content parity.
6. Return Safari and the PWA to the foreground and wait for an update check.
7. Confirm `Neue Version verfügbar` appears once for Build B.
8. Select `Später`; confirm the banner disappears and `Update anzeigen` is
   available near the footer build identifier.
9. Select `Update anzeigen`; confirm the notice reopens.
10. Select `Jetzt aktualisieren`; confirm the activating message appears and
    only one reload occurs.
11. Confirm the footer now shows Build B.
12. Repeat with the PWA backgrounded, then fully terminated and relaunched.
13. Verify favorites, monitor mode, personalization settings, and platform
    grouping remain unchanged.
14. Verify offline startup after a successful online visit. The shell may open,
    but live departures must not be presented as current.

The final v1.1.2 production verification is recorded below. The original
black-and-white styling regression was not reproduced during either Build A or
Build B verification. Its exact root cause was not established, so this is a
non-reproduction record rather than a root-cause or permanent-resolution claim.

## Final v1.1.2 production verification

Two distinct production builds were verified without clearing application
storage or unregistering service workers:

- Build A passed all 9 production checks.
- Build B passed all 18 production checks.
- GitHub Actions and post-deployment artifact validation passed for the
  deployed build.
- The update notification was deduplicated correctly on iPhone.
- `Später`, `Update anzeigen`, `Jetzt aktualisieren`, activation, and reload
  behaved correctly.
- Favorites, monitor mode, personalization settings, and platform grouping
  were preserved.
- Dark amber LED styling and Doto fonts remained present after updating and
  relaunching the standalone PWA.
- Offline startup worked after a successful online visit.

Automated tests cover activation timeout recovery and detection of a genuinely
newer waiting worker after an earlier dismissal. Those two edge cases were not
independently forced and verified on a physical iPhone; they remain explicitly
automated-only coverage. Under the current acceptance criteria, this does not
block publication because the two-build production transition, primary iPhone
lifecycle paths, data preservation, offline startup, and visual integrity all
passed. The edge-case coverage must remain in the regression suite and be
rechecked if the update lifecycle changes.

## Manual local verification

1. Run `npm run build` and inspect `dist/manifest.webmanifest`, `dist/sw.js`,
   and the files under `dist/icons/`.
2. Start a local production server for `dist/` and inspect the manifest and
   service worker in the browser DevTools Application panel.
3. Clear the Network panel, load the application online once, switch offline,
   and open it again. The application shell must appear; live data must not be
   presented as current.
4. In desktop Chrome, use the install icon in the address bar or choose
   Install from the browser menu.

The local checks do not start a development server automatically. GitHub Pages
verification must use a build with the `/chemnitz-live/` base path and the
published site.

## iPhone Safari and standalone PWA checklist

Physical verification for the primary release paths is complete. For the
Build A → Build B transition, the following was verified in Safari and the
installed standalone PWA:

- [x] Safari foreground/background and terminated/relaunched lifecycle paths.
- [x] Standalone PWA foreground/background and terminated/relaunched paths.
- [x] Notification deduplication and `Später` dismissal without reloading.
- [x] `Update anzeigen` reopening the dismissed update.
- [x] `Jetzt aktualisieren` progress, activation, and one reload only.
- [x] Offline startup without presenting cached departures as current.
- [x] Favorites, monitor mode, personalization settings, and platform
      grouping preservation.
- [x] Dark amber styling and Doto font assets after relaunch.
- [ ] Activation timeout recovery has not been independently forced on a
      physical iPhone; focused automated coverage is present.
- [ ] Newer-worker detection after dismissal has not been independently forced
      on a physical iPhone; focused automated coverage is present.

The two unchecked edge cases are not release blockers under the current
acceptance criteria because the normal two-build transition and all observed
user-facing update paths passed. They remain required regression coverage for
future lifecycle changes.
