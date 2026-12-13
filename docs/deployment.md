# CI and GitHub Pages

## Workflow

The [`.github/workflows/ci-pages.yml`](../.github/workflows/ci-pages.yml)
workflow runs for pull requests targeting `main`, pushes to `main`, and
manual `workflow_dispatch` runs. Every validation run executes `npm ci`, lint,
tests, the production build, dependency-independent Pages-artifact validation,
and static configuration checks.

Only a successful validation job on `main` can deploy. Pull requests validate
the build but do not deploy. A manual deployment must be started for the
`main` branch. Deployment concurrency cancels older conflicting Pages runs.

The workflow uses Node.js 22 LTS, npm dependency caching, and the official
GitHub Pages artifact and deployment actions. The production build sets:

```text
VITE_API_BASE_URL=https://chemnitz-live-api.shevandrin.workers.dev
VITE_BASE_PATH=/chemnitz-live/
```

The API address is public frontend configuration, not a secret. GitHub Actions
provides `GITHUB_SHA`; the build embeds its first seven characters as the
displayed build identifier.

## One-time repository settings

1. Open repository **Settings → Pages**.
2. Select **GitHub Actions** as the **Build and deployment** source.
3. Confirm that the default branch is `main` and that the workflow can access
   the repository and the `github-pages` environment.
4. Start the first workflow manually for `main`, or wait for a push to `main`.

The workflow requires no secrets, database, or Worker credentials. Cloudflare
Worker deployment remains a separate manual process.

## Artifact integrity validation

`npm run verify:pages-artifact` validates the generated `dist/` directory
before it is uploaded to Pages. The validator:

- rejects missing or zero-byte HTML, CSS, JavaScript, WOFF2, PNG, manifest, and
  service-worker files;
- parses `index.html`, `manifest.webmanifest`, and `sw.js` references;
- checks that every generated precache reference resolves to a non-empty local
  file;
- verifies the `/chemnitz-live/` base path in the manifest;
- rejects external or parent-traversing application asset references; and
- verifies that the expected GitHub SHA-derived build identifier is present in
  generated JavaScript.

The validator uses only Node.js built-ins and introduces no package dependency.

## Post-deployment smoke check

The deployment job downloads the exact generated artifact used by the Pages
upload and validates the public deployment against it. It performs two kinds
of probe:

1. A bounded `curl` probe checks the root, explicit `index.html`, and `sw.js`
   responses with a 10-second timeout, cache-bypass headers, and up to five
   retries.
2. The Node validator checks every HTML, CSS, JavaScript, font, icon, manifest,
   service-worker, and precache URL with a 10-second request timeout and six
   bounded attempts.

Each request includes a unique cache-busting query. A response passes only if
it has a successful HTTP status, a suitable MIME type, a non-empty body, and—
where the generated artifact is available—the same SHA-256 content as the
build artifact. The expected seven-character build identifier must also be
present. Therefore an older cached deployment, a zero-byte response, or an
HTML error page returned for a static asset cannot pass the smoke check.

The retries account for temporary GitHub Pages CDN propagation. Exhausted
retries fail the deployment workflow and must be investigated before treating
the deployment as verified.

## Production verification

The expected frontend address is:

<https://shevandrin.github.io/chemnitz-live/>

The historical successful Pages deployment was produced by CI run
`47539879089` from commit
`6ae926e765f5e61ec08eb78a6381fcdb3e780347` on `main`. The deployed footer
shows the corresponding short identifier `6ae926e`.

The following is the final v1.1.2 verification record. Build A passed all 9
production checks and Build B passed all 18 production checks. GitHub Actions
and the post-deployment artifact validator passed for the deployed build,
including the expected-build, MIME, body-size, SHA-256, and precache checks.

The remote validator previously failed because a `URL` object was passed to a
string-only base-path helper. The validator now passes the URL string, reports
validation context and stack traces for unexpected failures, and has a local
HTTP integration regression test covering remote MIME, SHA-256, and build-ID
validation. The workflow now uses `actions/upload-artifact@v6.0.0` and
`actions/download-artifact@v7.0.0`, whose Node.js 24 action runtimes remove the
previous Node.js 20 deprecation warnings.

The original black-and-white styling regression was not reproduced during
Build A or Build B, including standalone-PWA relaunch verification. Its exact
root cause was not established, so the result is recorded as non-reproduction,
not as a proven root-cause fix.

After a successful deployment, verify:

- The application, JavaScript, and CSS load under `/chemnitz-live/`.
- `manifest.webmanifest`, `sw.js`, and all five PNG icons return HTTP 200.
- The manifest contains `/chemnitz-live/` as `start_url` and `scope`.
- DevTools **Application** shows the manifest and registered service worker.
- The Network panel shows live-data requests to the deployed Worker.
- The service worker has no runtime-caching rule for Worker or CVAG responses.
- The shell opens after an online visit when offline; offline departures are
  not presented as current.
- Favorites and the selected mode survive reloads and service-worker updates.
- The version and seven-character build identifier match the deployed build.
- The post-deployment artifact smoke check passes for the newly deployed build,
  including MIME, body-size, SHA-256, and precache-reference validation.

For iOS Safari, open the site, choose **Share → Add to Home Screen**, and
verify the installed app. On desktop Chrome, use the address-bar install icon
or **Install** from the browser menu.

## Troubleshooting

- **Workflow does not start:** Confirm that the workflow is on `main` and that
  the pull request targets `main`.
- **`npm ci` fails:** Ensure `package-lock.json` matches `package.json` and
  retry locally with Node.js 22.
- **Build cannot reach the API:** Confirm the production values in the
  workflow; local builds can set `VITE_API_BASE_URL` and `VITE_BASE_PATH`.
- **No deployment after a green validation:** Pull requests intentionally do
  not deploy. Manual runs must target `main`, and Pages must use GitHub Actions.
- **Asset 404s:** Include the project path `/chemnitz-live/`; do not use the
  repository root as the production base path.
- **Zero-byte or HTML asset responses:** Inspect the independent `curl` and
  Node probe output. Confirm the expected build identifier, MIME type, body
  size, and SHA-256 comparison before retrying deployment verification.
- **Older build passes:** Confirm the cache-busting query was used and that the
  fetched JavaScript contains the current seven-character build identifier.
- **No live departures:** Check the Worker URL, browser CORS, and Network
  errors. This workflow does not deploy the Worker.

## Two-build production verification

Use two distinct frontend builds and retain the generated artifact for each.
This procedure verifies update behavior without clearing storage or
unregistering service workers.

1. Deploy Build A through the normal workflow and record its build identifier.
2. Run the post-deployment smoke check and confirm all asset comparisons pass.
3. In Safari and the installed standalone PWA, record a favorite, monitor mode,
   personalization settings, and platform grouping state.
4. Confirm Build A is active and open the shell once online.
5. Deploy Build B and wait for the bounded smoke check to validate Build B.
6. Return both clients to the foreground. Confirm one update notification for
   Build B.
7. Select `Später`, verify the banner disappears, and verify `Update anzeigen`
   appears near the footer build identifier.
8. Reopen the notice and select `Jetzt aktualisieren`.
9. Verify the progress state, one reload, the Build B identifier, and preserved
   local preferences.
10. Repeat with the Safari tab and PWA backgrounded, then repeat after full
    PWA termination and relaunch.
11. Verify offline shell startup without treating cached departures as live.
12. Record all worker states, controller changes, network response sizes, MIME
    types, and console errors.

The primary physical iPhone verification and production smoke verification are
complete for Build A and Build B. Activation-timeout recovery and newer-worker
detection after dismissal have automated coverage but were not independently
forced on a physical iPhone. They are not release blockers under the current
acceptance criteria because the normal two-build transition and all observed
user-facing update paths passed; retain them as explicit residual test items.

## Release and rollback

The v1.0.0 release checklist is complete and the release is published at
<https://github.com/shevandrin/chemnitz-live/releases/tag/v1.0.0>. The current
application version is now `1.1.2` in `package.json` and `package-lock.json`;
the v1.0.0 and v1.1.0 release references remain historical.

The v1.1.0 Personalization implementation was published on 2026-12-05. Its
production build continues to use
`VITE_BASE_PATH=/chemnitz-live/` and the existing public Worker URL. No Worker
deployment was required for this frontend-only release.

GitHub Release: <https://github.com/shevandrin/chemnitz-live/releases/tag/v1.1.0>

The v1.1.1 Platform Grouping implementation remains historically verified and
is included in the published v1.1.2 release. It changes only frontend
presentation and requires no Worker redeployment.

Existing `chemnitz-live:favorites:v1` and `chemnitz-live:mode:v1` localStorage
keys remain unchanged. Missing personalization settings use the documented
defaults, so existing v1.0.0 installations are upgraded without deleting
favorites or the selected mode.

The v1.1.2 release also preserves the existing settings storage key and adds no
new persistence for update dismissal. CL-117 and all v1.1.2 backlog work are
complete with the residual
automated-only edge-case coverage documented above. The original iPhone
styling regression was not reproduced, but its exact root cause remains
unestablished.

Release: <https://github.com/shevandrin/chemnitz-live/releases/tag/v1.1.2>

A frontend rollback can republish a previously verified `dist/` artifact or
revert `main` to a known-good commit and rerun the workflow. The Cloudflare
Worker is managed separately; a frontend rollback does not change it. Worker
rollbacks require a separate Wrangler deployment of a known version.

Practical rollback procedure:

1. Identify the last known-good commit and successful CI run.
2. Revert `main` to that commit, or obtain its preserved Pages artifact.
3. Run the workflow validation and inspect the generated artifact.
4. Deploy the validated artifact through the GitHub Pages deployment job.
5. Verify the production URL, manifest, service worker, API configuration,
   and displayed build identifier.

## Dependency audit

`npm audit --omit=dev` currently reports no production vulnerabilities. The
full audit reports four moderate findings in the build-only PWA toolchain:

- `vite-plugin-pwa` depends on `workbox-build`.
- `workbox-build` depends on `glob`.
- The affected `glob` dependency includes vulnerable `minimatch` versions.

These packages are used to generate the service worker and are not shipped as
browser runtime dependencies. npm proposes `npm audit fix --force`, which
would install `vite-plugin-pwa@1.1.0` and introduce a breaking version change.
No forced upgrade was applied. Reassess the toolchain separately before a
future maintenance release.
