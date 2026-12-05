# PWA-Verhalten

## Build und Pfade

Die Vite-Konfiguration verwendet in Produktions-Builds standardmäßig
`/chemnitz-live/` als Base-Pfad für GitHub Pages. Für lokale Entwicklung bleibt
der Base-Pfad `/`. Ein anderer Pfad kann beim Build mit
`VITE_BASE_PATH=/mein-pfad/` gesetzt werden. Manifest, Service Worker und
statische Icons verwenden denselben Pfad.

Die API-Adresse bleibt davon unabhängig und wird mit `VITE_API_BASE_URL`
konfiguriert.

## Manifest und Icons

Das Manifest wird mit `vite-plugin-pwa` erzeugt. Es verwendet den Namen
`Chemnitz Live`, die Sprache `de`, den Standalone-Modus und das freigegebene
amberfarbene Dot-Matrix-Tram-Motiv. Die verwendeten PNG-Dateien sind:

- `public/favicon.png` — 32 × 32 Pixel
- `public/icons/apple-touch-icon.png` — 180 × 180 Pixel
- `public/icons/icon-192.png` — 192 × 192 Pixel
- `public/icons/icon-512.png` — 512 × 512 Pixel
- `public/icons/icon-maskable.png` — 512 × 512 Pixel, als `maskable` im Manifest

Die Maske hält das Tram-Motiv innerhalb der zentralen Safe Area des 512-Pixel-
Icons. Die Gestaltung ist kein offizielles CVAG-Branding. Ein unreferenziertes
altes SVG-Transportmotiv wurde entfernt.

## Caching und Updates

Der generierte Service Worker precacht ausschließlich den statischen
Anwendungsshell und die während des Builds erzeugten statischen Assets. Es gibt
keine Runtime-Caching-Regel. Antworten der CVAG-API und des Cloudflare Workers
werden daher nicht vom Service Worker gecacht.

Die lokal eingebundenen Doto-WOFF2-Dateien für die Gewichte 400 und 700 gehören
zu den statischen Assets und werden ebenfalls precacht. Die Lizenz liegt als
`src/assets/fonts/OFL.txt` neben den Dateien.

Updates verwenden die sichere `prompt`-Strategie. Ein neues Service-Worker-
Release übernimmt nicht ungefragt während der Anzeige von Abfahrten. Nach
einem neuen Deployment wird das Update beim nächsten Seitenaufruf oder bei der
nächsten Service-Worker-Prüfung angeboten; ein Neuladen kann dann bewusst durch
den Nutzer erfolgen.

### Observed iOS update delay

Manual verification showed that the installed iPhone PWA adopted a published
frontend update only after a delay. The update eventually became available
without reinstalling the application. This observation does not establish a
specific cause or determine whether the service worker, browser cache, GitHub
Pages, or iOS update behavior was the determining factor. The technical
investigation is tracked as [CL-104](./backlog.md#cl-104--investigate-ios-pwa-update-delay)
before the v1.0.0 release.

Die App kann nach einem erfolgreichen Online-Aufruf offline geöffnet werden.
Favoriten und der zuletzt gewählte Modus kommen weiterhin aus `localStorage`.
Der Service Worker löscht diese lokalen Präferenzen bei Updates nicht; die
Anwendung verwendet weiterhin versionierte Schlüssel und validiert die Werte
beim Lesen.
Live-Abfahrten werden offline nicht als aktuell ausgegeben; bestehende
Netzwerk- und Fehlerzustände bleiben maßgeblich.

## Manuelle Prüfung

1. `npm run build` ausführen und `dist/manifest.webmanifest`, `dist/sw.js`
   sowie die Dateien unter `dist/icons/` prüfen.
2. Einen lokalen Produktionsserver für `dist/` starten und in den DevTools im
   Bereich „Application“ Manifest und Service Worker prüfen.
3. Den Network-Tab leeren, die Anwendung einmal online laden, offline schalten
   und die Seite erneut öffnen. Der Anwendungsshell muss erscheinen; eine
   Live-Aktualisierung darf nicht als erfolgreich dargestellt werden.
4. Für iOS Safari die Seite öffnen, „Teilen“ → „Zum Home-Bildschirm“ wählen
   und die gestartete App prüfen.
5. In Desktop-Chrome das Install-Symbol in der Adressleiste oder „App
   installieren“ im Menü verwenden.

Die lokale Prüfung startet keinen Entwicklungsserver automatisch. Für eine
GitHub-Pages-Prüfung muss später ein Build mit dem Base-Pfad
`/chemnitz-live/` und die veröffentlichte Seite verwendet werden.
