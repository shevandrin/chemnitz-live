# v1.0.0 Release Checklist

## Automated checks

- [ ] `npm ci` succeeds on Node.js 22 LTS.
- [ ] `npm run test` passes.
- [ ] `npm run lint` passes.
- [ ] `npm run build` passes with the production Worker URL and
      `VITE_BASE_PATH=/chemnitz-live/`.
- [ ] `npm audit` and `npm audit --omit=dev` results are reviewed.
- [ ] No secrets, precise locations, or complete live API responses are
      committed.

## Production artifact and PWA

- [ ] `dist/index.html`, `manifest.webmanifest`, `sw.js`, and all five PNG
      icons exist.
- [ ] Manifest `start_url` and `scope` are `/chemnitz-live/`.
- [ ] Service-worker scope and registration use the project path.
- [ ] Doto 400/700 WOFF2 assets and `src/assets/fonts/OFL.txt` are present;
      fonts are precached.
- [ ] `sw.js` contains no runtime caching rule or live API URL.
- [x] Installed app update uses the prompt flow and does not clear favorites
      or the persisted mode.
- [x] Update detection and `Neue Version verfügbar` notification display are
      verified in the installed iPhone PWA.
- [x] `Später` dismisses the notification without reloading the application.
- [x] Closing all controlled clients allows natural service-worker activation;
      the next launch displays the new build identifier.
- [ ] `Jetzt aktualisieren` explicitly activates the waiting worker and reloads
      the application.

## Browser and responsive checks

- [ ] Verify deployed frontend at
      <https://shevandrin.github.io/chemnitz-live/>.
- [ ] Check widths 320, 375, 390, and 430 CSS pixels: no horizontal scroll,
      readable countdowns, and wrapping station/destination names.
- [ ] Check desktop keyboard navigation and visible focus indicators.
- [ ] Check browser zoom and increased text-size behavior.
- [ ] Confirm reduced-motion preference does not introduce motion.
- [ ] Confirm icon-only controls have meaningful accessible names.
- [ ] Confirm countdown updates do not continuously announce to screen readers.
- [ ] Confirm loading, empty, stale, partial-error, and permission-denied
      states are understandable in German.

## Lifecycle and resilience

- [ ] Nearby mode requests location on startup, mode switch, foreground return,
      and manual refresh, but not on each 30-second poll.
- [ ] Favorites mode starts without geolocation and loads saved stations.
- [ ] Hidden tabs stop polling and countdown timers.
- [ ] Foreground return refreshes the current mode once.
- [ ] Partial station failures retain successful station data.
- [ ] Expired departures disappear without another API request.
- [ ] Network interruption, 429, 5xx, and `Retry-After` behavior are checked.
- [ ] Offline shell opens without presenting live departures as current.

## Infrastructure and release

- [ ] Worker CORS is verified from the deployed frontend origin.
- [ ] Worker exposes only the documented GET/OPTIONS endpoint families.
- [ ] GitHub Pages source is set to GitHub Actions.
- [ ] CI is green on `main`; deployment is not run from a pull request.
- [ ] Production smoke test confirms API requests reach the deployed Worker.
- [ ] Rollback artifact or previous known-good commit is identified.
- [ ] User explicitly approves the release before creating a tag or GitHub
      Release.

