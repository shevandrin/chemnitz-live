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

## Caching and updates

The generated service worker precaches only the static application shell and
static assets produced during the build. There is no runtime caching rule, so
responses from the CVAG API and Cloudflare Worker are not cached by the service
worker.

The locally bundled Doto WOFF2 files for weights 400 and 700 are static assets
and are also precached. The license is stored in
`src/assets/fonts/OFL.txt`.

Updates use the safe `prompt` strategy. A new service-worker release is not
activated without user action while departures are being viewed. The React
PWA registration checks for updates on application startup and when the page
returns to the foreground. Foreground checks are throttled to once per 60
seconds and failures, including offline failures, are ignored gracefully.

The startup and foreground checks only ask the active registration to check for
an update. They do not activate a waiting worker or reload the page. Activation
and reload occur only after the user selects `Jetzt aktualisieren`. Therefore,
if no waiting worker is detected during a verification session, the absence of
the update notification is expected and does not test the confirmation flow.

When a waiting service worker is detected, the application displays a concise
German notification with `Neue Version verfügbar`, `Jetzt aktualisieren`, and
`Später`. `Jetzt aktualisieren` activates the waiting worker and reloads the
application; `Später` dismisses the notification. The prompt is not duplicated
and there is no forced automatic reload.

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

The latest manual verification confirmed update detection and display of the
`Neue Version verfügbar` notification in the installed iPhone PWA. Selecting
`Später` dismissed the notification without reloading the application, and the
build identifier remained unchanged. After the application was completely
closed through the iOS app switcher, the next launch displayed the new build
identifier. This is consistent with natural service-worker activation after
all controlled clients have closed.

The new build identifier matched the deployed commit, favorites and the
selected mode were preserved, and the offline shell remained usable. Explicit
activation through `Jetzt aktualisieren` also successfully updated the
application. The delay observed before the update became available has no
confirmed root cause.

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

## Manual verification

1. Run `npm run build` and inspect `dist/manifest.webmanifest`, `dist/sw.js`,
   and the files under `dist/icons/`.
2. Start a local production server for `dist/` and inspect the manifest and
   service worker in the browser DevTools Application panel.
3. Clear the Network panel, load the application online once, switch offline,
   and open it again. The application shell must appear; live data must not be
   presented as current.
4. Open the site in iOS Safari, choose Share → Add to Home Screen, and open
   the installed app.
5. In desktop Chrome, use the install icon in the address bar or choose
   Install from the browser menu.

The local checks do not start a development server automatically. GitHub Pages
verification must use a build with the `/chemnitz-live/` base path and the
published site.
