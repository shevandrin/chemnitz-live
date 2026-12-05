# CI and GitHub Pages

## Workflow

The [`.github/workflows/ci-pages.yml`](../.github/workflows/ci-pages.yml)
workflow runs for pull requests targeting `main`, pushes to `main`, and
manual `workflow_dispatch` runs. Every validation run executes `npm ci`, lint,
tests, the production build, and static Pages-artifact checks.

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

## Production verification

The expected frontend address is:

<https://shevandrin.github.io/chemnitz-live/>

The current successful Pages deployment was produced by CI run `47539879089`
from commit
`6ae926e765f5e61ec08eb78a6381fcdb3e780347` on `main`. The deployed footer
shows the corresponding short identifier `6ae926e`.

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
- **No live departures:** Check the Worker URL, browser CORS, and Network
  errors. This workflow does not deploy the Worker.

## Release and rollback

The v1.0.0 release checklist is complete and the release is published at
<https://github.com/shevandrin/chemnitz-live/releases/tag/v1.0.0>. The current
application version is now `1.1.1` in `package.json` and `package-lock.json`;
the v1.0.0 and v1.1.0 release references remain historical.

The v1.1.0 Personalization implementation was published on 2026-12-05. Its
production build continues to use
`VITE_BASE_PATH=/chemnitz-live/` and the existing public Worker URL. No Worker
deployment was required for this frontend-only release.

GitHub Release: <https://github.com/shevandrin/chemnitz-live/releases/tag/v1.1.0>

The v1.1.1 Platform Grouping implementation is ready for release. It changes
only frontend presentation and requires no Worker redeployment.

Existing `chemnitz-live:favorites:v1` and `chemnitz-live:mode:v1` localStorage
keys remain unchanged. Missing personalization settings use the documented
defaults, so existing v1.0.0 installations are upgraded without deleting
favorites or the selected mode.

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
