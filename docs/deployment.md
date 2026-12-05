# CI und GitHub Pages

## Workflow

Die Workflow-Datei [`.github/workflows/ci-pages.yml`](../.github/workflows/ci-pages.yml)
läuft bei Pull Requests nach `main`, bei Pushes nach `main` und per manuellem
`workflow_dispatch`. Jeder Lauf installiert mit `npm ci`, führt Linting, Tests
und den Produktions-Build aus und prüft anschließend die erwarteten Pages-
Artefakte.

Nur ein erfolgreicher Lauf auf `main` darf deployen. Pull Requests validieren
den Build, veröffentlichen aber nichts. Ein manueller Lauf muss mit dem Branch
`main` gestartet werden. Die Deployment-Job-Bedingung verhindert Deployments
von anderen Branches. Die Concurrency-Gruppe bricht ältere konkurrierende
Pages-Läufe ab.

Der Workflow verwendet Node.js 22 LTS, npm-Cache über `actions/setup-node`,
`actions/upload-pages-artifact` und `actions/deploy-pages`. In der
Produktionsphase werden gesetzt:

```text
VITE_API_BASE_URL=https://chemnitz-live-api.shevandrin.workers.dev
VITE_BASE_PATH=/chemnitz-live/
```

Die API-Adresse ist öffentliche Frontend-Konfiguration und kein Secret.

## Einmalige Repository-Einstellungen

1. Repository **Settings → Pages** öffnen.
2. Unter **Build and deployment** als Source **GitHub Actions** auswählen.
3. Prüfen, dass der Standardbranch `main` heißt und der Workflow Zugriff auf
   das Repository und die Pages-Umgebung hat.
4. Den ersten Workflow manuell mit `main` starten oder nach einem Push auf
   `main` abwarten.

Der Workflow benötigt keine Secrets, Datenbank oder Worker-Credentials. Die
Cloudflare-Worker-Bereitstellung bleibt ein separater manueller Prozess.

## Produktionsprüfung

Die erwartete Adresse ist:

<https://shevandrin.github.io/chemnitz-live/>

Nach einem erfolgreichen Deployment prüfen:

- Startseite, JavaScript und CSS laden unter `/chemnitz-live/`.
- `manifest.webmanifest`, `sw.js`, `registerSW.js` und die Icons laden mit
  HTTP 200.
- Das Manifest enthält `/chemnitz-live/` als `start_url` und `scope`.
- DevTools **Application** zeigt Manifest und registrierten Service Worker.
- Der Network-Tab zeigt Requests an den bestehenden Worker für Live-Daten.
- Der Service Worker enthält keine Runtime-Caching-Regel für Worker- oder
  CVAG-Antworten.
- Nach einem Online-Aufruf kann die Shell offline geöffnet werden; offline
  werden Abfahrten nicht als aktuell ausgegeben.
- Favoriten und Modus bleiben nach einem Reload erhalten.

Für iOS Safari die Seite öffnen, **Teilen → Zum Home-Bildschirm** wählen und
die gestartete App prüfen. Auf Desktop-Chrome kann die Installation über das
Install-Symbol in der Adressleiste oder über **App installieren** im Menü
gestartet werden.

## Fehlersuche

- **Workflow startet nicht:** Prüfen, dass der Workflow auf `main` liegt und
  der Pull Request tatsächlich gegen `main` zielt.
- **`npm ci` schlägt fehl:** `package-lock.json` muss mit `package.json`
  synchron sein; lokal `npm ci` mit Node.js 22 prüfen.
- **Build findet API nicht:** Die Produktionswerte werden im Workflow gesetzt;
  lokale Builds können sie mit `VITE_API_BASE_URL=... VITE_BASE_PATH=...`
  erhalten.
- **Kein Deployment trotz grünem Build:** Für Pull Requests ist das bewusst
  deaktiviert. Bei manueller Ausführung muss der Ref `main` sein. Danach
  prüfen, dass Pages als Actions-Quelle konfiguriert ist.
- **404 auf Assets:** Die URL muss den Projektpfad `/chemnitz-live/` enthalten;
  nicht die Repository-Root verwenden.
- **Keine Live-Daten:** Worker-URL, Browser-CORS und die Network-Fehler prüfen.
  Der Worker wird nicht durch diesen Workflow deployt.

## Release und Rollback

Vor einem v1.0.0-Release die Schritte in
[`docs/release-checklist.md`](release-checklist.md) ausführen. Die Version
steht in `package.json` und `package-lock.json`; Git-Tags und GitHub Releases
werden erst nach ausdrücklicher Freigabe erstellt.

Ein Frontend-Rollback erfolgt durch das erneute Veröffentlichen eines zuvor
geprüften `dist/`-Artefakts über GitHub Pages oder durch einen gezielten Revert
auf `main`, der den Workflow erneut ausführt. Der Cloudflare Worker wird
separat verwaltet; ein Frontend-Rollback ändert ihn nicht. Worker-Rollbacks
erfordern eine separate Wrangler-Bereitstellung einer bekannten Version.

## Audit-Befund

`npm audit --omit=dev` meldet keine Produktionsschwachstellen. Der vollständige
Entwicklungsbaum meldet vier moderate, miteinander verbundene Findings:

- `vite-plugin-pwa` zieht `workbox-build` ein.
- `workbox-build` zieht `glob` ein.
- `glob` verwendet eine betroffene verschachtelte `minimatch`-Version.

Die Hinweise betreffen Build-/Service-Worker-Generierung und werden nicht in
die Browser-Runtime ausgeliefert. npm nennt als automatische Lösung die
Version `vite-plugin-pwa@1.1.0`, die gegenüber der aktuell verwendeten
Version `2.0.0` eine inkompatible Major-Änderung beziehungsweise einen
Downgrade darstellt. Deshalb wurde kein `npm audit fix --force` und kein
unabhängiges Upgrade ausgeführt. Vor dem Release sollte das Plugin gezielt
aktualisiert oder ersetzt und anschließend Build, Audit und PWA-Artefakt
erneut geprüft werden.
