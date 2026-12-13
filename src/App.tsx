import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { createCvagClient } from './api/cvagClient'
import {
  createGeolocationAdapter,
  GeolocationAdapterError,
  type LocationCoordinates,
} from './geolocation/geolocation'
import type { AppSettings, FavoriteStation, MonitorMode, Station } from './domain/models'
import { createNearbySearchController } from './nearby/search'
import {
  createDepartureLoadController,
  type DepartureStationGroup,
} from './departures/loader'
import { DepartureGroups, type DepartureViewState } from './departures/DepartureGroups'
import {
  toggleExpandedStation,
} from './departures/expansion'
import {
  addFavorite,
  DEFAULT_APP_SETTINGS,
  readAppSettings,
  readFavorites,
  readMonitorMode,
  removeFavorite,
  writeAppSettings,
  writeMonitorMode,
} from './storage/preferences'
import { StationPicker } from './stations/StationPicker'
import { SettingsPanel } from './settings/SettingsPanel'
import {
  createSettingsSearchLifecycle,
  type SettingsSearchLifecycle,
} from './settings/searchLifecycle'
import {
  COUNTDOWN_INTERVAL_MS,
  DEPARTURE_POLL_INTERVAL_MS,
  getBackoffDelayMs,
} from './refresh/policy'
import { createRefreshLifecycle, type RefreshLifecycle } from './refresh/lifecycle'
import {
  PWA_UPDATE_CHECK_THROTTLE_MS,
  shouldCheckForPwaUpdate,
} from './pwa/updatePolicy'
import {
  createPwaUpdateLifecycle,
  type PwaUpdateSnapshot,
} from './pwa/updateLifecycle'
import './App.css'

type NearbyViewState =
  | 'loading-location'
  | 'loading-stations'
  | 'ready'
  | 'empty'
  | 'location-denied'
  | 'location-unavailable'
  | 'error'

interface RefreshOutcome {
  completed: boolean
  transientFailure: boolean
  backoffError?: unknown
}

const cvagClient = createCvagClient()
const geolocation = createGeolocationAdapter()

function RefreshIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M20 11a8 8 0 0 0-14.7-4L3 10m0-4v4h4M4 13a8 8 0 0 0 14.7 4L21 14m0 4v-4h-4" />
    </svg>
  )
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

function SettingsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm0-5v2m0 13v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M3 12h2m14 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
    </svg>
  )
}

function App() {
  const serviceWorkerRegistration = useRef<ServiceWorkerRegistration | undefined>(undefined)
  const lastPwaUpdateCheckMs = useRef(0)
  const [pwaUpdateSnapshot, setPwaUpdateSnapshot] = useState<PwaUpdateSnapshot>({
    state: 'idle',
    waitingWorker: null,
    error: null,
  })
  const pwaUpdateLifecycle = useMemo(
    () => createPwaUpdateLifecycle({
      onReload: () => window.location.reload(),
      onStateChange: setPwaUpdateSnapshot,
    }),
    [],
  )
  const checkPwaUpdate = useCallback((force = false) => {
    const registration = serviceWorkerRegistration.current
    const nowMs = Date.now()

    if (
      registration === undefined ||
      document.visibilityState === 'hidden' ||
      (!force && !shouldCheckForPwaUpdate(
        nowMs,
        lastPwaUpdateCheckMs.current,
        PWA_UPDATE_CHECK_THROTTLE_MS,
      ))
    ) {
      return
    }

    lastPwaUpdateCheckMs.current = nowMs
    void pwaUpdateLifecycle.check(async () => {
      await registration.update()
    })
  }, [pwaUpdateLifecycle])

  const {
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    onNeedRefresh: () => pwaUpdateLifecycle.handleNeedRefresh(),
    onNeedReload: () => pwaUpdateLifecycle.handleNeedReload(),
    onRegisterError: () => pwaUpdateLifecycle.fail('Update konnte nicht geprüft werden'),
    onRegisteredSW: (_scriptUrl, registration) => {
      serviceWorkerRegistration.current = registration
      pwaUpdateLifecycle.attachRegistration(registration)
      checkPwaUpdate()
    },
  })
  useEffect(() => () => pwaUpdateLifecycle.dispose(), [pwaUpdateLifecycle])
  const [mode, setMode] = useState<MonitorMode>(() => readMonitorMode())
  const [favorites, setFavorites] = useState<FavoriteStation[]>(() => readFavorites())
  const [nearbyState, setNearbyState] = useState<NearbyViewState>('loading-location')
  const [nearbyStations, setNearbyStations] = useState<Station[]>([])
  const [departureGroups, setDepartureGroups] = useState<DepartureStationGroup[]>([])
  const [departureState, setDepartureState] = useState<DepartureViewState>('idle')
  const [displayNowMs, setDisplayNowMs] = useState(0)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [settings, setSettings] = useState<AppSettings>(() => readAppSettings())
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [expandedStationIds, setExpandedStationIds] = useState<Set<string>>(
    () => new Set(),
  )
  const settingsButtonRef = useRef<HTMLButtonElement>(null)
  const requestVersion = useRef(0)
  const nearbyController = useRef(createNearbySearchController(cvagClient))
  const departureController = useRef(createDepartureLoadController(cvagClient))
  const departureGroupsRef = useRef<DepartureStationGroup[]>([])
  const nearbyStationsRef = useRef(nearbyStations)
  const favoritesRef = useRef(favorites)
  const modeRef = useRef(mode)
  const settingsRef = useRef(settings)
  const lastCoordinatesRef = useRef<LocationCoordinates | null>(null)
  const settingsSearchLifecycle = useRef<SettingsSearchLifecycle | null>(null)
  const refreshInFlight = useRef(false)
  const backoffFailureCount = useRef(0)
  const automaticRefreshRef = useRef<() => void>(() => undefined)
  const countdownUpdateRef = useRef<() => void>(() => undefined)
  const lifecycle = useRef<RefreshLifecycle | null>(null)
  const favoriteIds = useMemo(
    () => new Set(favorites.map((favorite) => favorite.id)),
    [favorites],
  )
  const stationMembershipKey = useMemo(() => {
    const stations = mode === 'nearby' ? nearbyStations : favorites
    return stations.map(({ id }) => id).sort().join('|')
  }, [favorites, mode, nearbyStations])
  const previousMembershipRef = useRef({ mode, stationMembershipKey })

  useEffect(() => {
    nearbyStationsRef.current = nearbyStations
    favoritesRef.current = favorites
    modeRef.current = mode
  }, [favorites, mode, nearbyStations])

  useEffect(() => {
    const previous = previousMembershipRef.current
    if (previous.mode !== mode || previous.stationMembershipKey !== stationMembershipKey) {
      setExpandedStationIds(new Set())
    }
    previousMembershipRef.current = { mode, stationMembershipKey }
  }, [mode, stationMembershipKey])

  useEffect(() => {
    settingsRef.current = settings
    writeAppSettings(settings)
  }, [settings])

  useEffect(() => {
    writeMonitorMode(mode)
  }, [mode])

  const clearPollTimer = useCallback(() => {
    lifecycle.current?.stopPolling()
  }, [])

  const schedulePoll = useCallback(
    (delayMs: number) => {
      lifecycle.current?.schedulePoll(delayMs)
    },
    [],
  )

  const cancelActiveRequests = useCallback(() => {
    requestVersion.current += 1
    nearbyController.current.cancel()
    departureController.current.cancel()
  }, [])

  const commitDepartureGroups = useCallback((groups: DepartureStationGroup[]) => {
    departureGroupsRef.current = groups
    setDepartureGroups(groups)
  }, [])

  const resetDepartureState = useCallback(() => {
    commitDepartureGroups([])
    setDepartureState('idle')
    setDisplayNowMs(0)
  }, [commitDepartureGroups])

  const refreshDepartureStations = useCallback(
    async (stations: readonly Station[]): Promise<RefreshOutcome> => {
      if (
        stations.length === 0 ||
        refreshInFlight.current ||
        document.visibilityState === 'hidden'
      ) {
        return { completed: false, transientFailure: false }
      }

      refreshInFlight.current = true
      setDepartureState('loading')

      try {
        const result = await departureController.current.load(stations)

        if (result === null) {
          return { completed: false, transientFailure: false }
        }

        const previousById = new Map(
          departureGroupsRef.current.map((group) => [group.station.id, group]),
        )
        const merged = result.map((group) => {
          if (group.status === 'success') {
            return group
          }

          const previous = previousById.get(group.station.id)
          return previous === undefined
            ? group
            : { ...previous, status: 'error' as const, error: group.error }
        })
        const hasFailure = result.some((group) => group.status === 'error')
        const backoffError = result.find(
          (group) => group.status === 'error' && getBackoffDelayMs(1, group.error) !== null,
        )?.error
        const transientFailure = backoffError !== undefined

        commitDepartureGroups(merged)
        setDisplayNowMs(Date.now())
        setDepartureState('ready')

        if (!hasFailure) {
          backoffFailureCount.current = 0
        }

        return { completed: true, transientFailure, backoffError }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return { completed: false, transientFailure: false }
        }

        setDepartureState(departureGroupsRef.current.length > 0 ? 'ready' : 'error')
        return {
          completed: true,
          transientFailure: getBackoffDelayMs(1, error) !== null,
          backoffError: error,
        }
      } finally {
        refreshInFlight.current = false
      }
    },
    [commitDepartureGroups],
  )

  const loadNearbyStations = useCallback(
    async (preserveDepartures = true, useCachedCoordinates = false) => {
      clearPollTimer()
      const version = ++requestVersion.current
      nearbyController.current.cancel()
      departureController.current.cancel()
      if (!preserveDepartures) {
        resetDepartureState()
      }
      const cachedCoordinates = useCachedCoordinates
        ? lastCoordinatesRef.current
        : null
      setNearbyState(cachedCoordinates === null ? 'loading-location' : 'loading-stations')

      try {
        const coordinates = cachedCoordinates ?? await geolocation.getCurrentPosition()
        lastCoordinatesRef.current = coordinates

        if (version !== requestVersion.current) {
          return
        }

        setNearbyState('loading-stations')
        const result = await nearbyController.current.search(
          coordinates,
          settingsRef.current,
        )

        if (version !== requestVersion.current || result === null) {
          return
        }

        setNearbyStations(result)
        nearbyStationsRef.current = result

        if (result.length === 0) {
          commitDepartureGroups([])
          setDepartureState('ready')
          setNearbyState('empty')
          return
        }

        setNearbyState('ready')
        const outcome = await refreshDepartureStations(result)
        if (outcome.completed) {
          backoffFailureCount.current = outcome.transientFailure
            ? backoffFailureCount.current + 1
            : 0
          schedulePoll(
            outcome.transientFailure
              ? getBackoffDelayMs(backoffFailureCount.current, outcome.backoffError) ?? DEPARTURE_POLL_INTERVAL_MS
              : DEPARTURE_POLL_INTERVAL_MS,
          )
        }
      } catch (error) {
        if (version !== requestVersion.current) {
          return
        }

        if (error instanceof GeolocationAdapterError) {
          setNearbyState(
            error.kind === 'denied' ? 'location-denied' : 'location-unavailable',
          )
          return
        }

        setNearbyState('error')
      }
    },
    [clearPollTimer, commitDepartureGroups, refreshDepartureStations, resetDepartureState, schedulePoll],
  )

  const loadFavoriteDepartures = useCallback(
    async (preserveDepartures = true) => {
      clearPollTimer()
      const version = ++requestVersion.current
      nearbyController.current.cancel()
      departureController.current.cancel()
      setNearbyStations([])
      if (!preserveDepartures) {
        resetDepartureState()
      }

      if (favorites.length === 0) {
        setDepartureState('ready')
        return
      }

      const outcome = await refreshDepartureStations(favorites)
      if (version !== requestVersion.current || !outcome.completed) {
        return
      }

      backoffFailureCount.current = outcome.transientFailure
        ? backoffFailureCount.current + 1
        : 0
      schedulePoll(
        outcome.transientFailure
          ? getBackoffDelayMs(backoffFailureCount.current, outcome.backoffError) ?? DEPARTURE_POLL_INTERVAL_MS
          : DEPARTURE_POLL_INTERVAL_MS,
      )
    },
    [clearPollTimer, favorites, refreshDepartureStations, resetDepartureState, schedulePoll],
  )

  const refreshCurrentMode = useCallback(() => {
    if (modeRef.current === 'nearby') {
      void loadNearbyStations(true)
    } else {
      void loadFavoriteDepartures(true)
    }
  }, [loadFavoriteDepartures, loadNearbyStations])

  const runAutomaticRefresh = useCallback(async () => {
    if (document.visibilityState === 'hidden' || refreshInFlight.current) {
      return
    }

    const stations = modeRef.current === 'nearby'
      ? nearbyStationsRef.current
      : favoritesRef.current
    const outcome = await refreshDepartureStations(stations)

    if (outcome.completed) {
      backoffFailureCount.current = outcome.transientFailure
        ? backoffFailureCount.current + 1
        : 0
      const delay = outcome.transientFailure
        ? getBackoffDelayMs(backoffFailureCount.current, outcome.backoffError) ?? DEPARTURE_POLL_INTERVAL_MS
        : DEPARTURE_POLL_INTERVAL_MS
      schedulePoll(delay)
    }
  }, [refreshDepartureStations, schedulePoll])

  useEffect(() => {
    automaticRefreshRef.current = () => {
      void runAutomaticRefresh()
    }
  }, [runAutomaticRefresh])

  useEffect(() => {
    countdownUpdateRef.current = () => {
      setDisplayNowMs(Date.now())
    }
  }, [])

  useEffect(() => {
    const currentLifecycle = createRefreshLifecycle({
      pollIntervalMs: DEPARTURE_POLL_INTERVAL_MS,
      countdownIntervalMs: COUNTDOWN_INTERVAL_MS,
      isVisible: () => document.visibilityState !== 'hidden',
      onPoll: () => automaticRefreshRef.current(),
      onCountdown: () => countdownUpdateRef.current(),
    })
    lifecycle.current = currentLifecycle

    return () => {
      currentLifecycle.dispose()
      lifecycle.current = null
    }
  }, [])

  useEffect(() => {
    if (mode !== 'nearby') {
      return
    }

    const startupTimer = window.setTimeout(() => {
      void loadNearbyStations(false)
    }, 0)

    return () => {
      window.clearTimeout(startupTimer)
      cancelActiveRequests()
    }
  }, [cancelActiveRequests, loadNearbyStations, mode])

  useEffect(() => {
    if (mode !== 'favorites') {
      return
    }

    const startupTimer = window.setTimeout(() => {
      void loadFavoriteDepartures(false)
    }, 0)

    return () => {
      window.clearTimeout(startupTimer)
      cancelActiveRequests()
    }
  }, [cancelActiveRequests, loadFavoriteDepartures, mode])

  useEffect(() => {
    return () => {
      settingsSearchLifecycle.current?.dispose()
      settingsSearchLifecycle.current = null
    }
  }, [])

  useEffect(() => {
    if (settingsSearchLifecycle.current === null) {
      settingsSearchLifecycle.current = createSettingsSearchLifecycle({
        initialSettings: settings,
        isNearby: () => modeRef.current === 'nearby',
        onSearch: () => {
          void loadNearbyStations(true, true)
        },
      })
    } else {
      settingsSearchLifecycle.current.update(settings)
    }
  }, [loadNearbyStations, settings])

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        lifecycle.current?.handleVisibilityChange()
        cancelActiveRequests()
        return
      }

      lifecycle.current?.handleVisibilityChange()
      setDisplayNowMs(Date.now())
      checkPwaUpdate()
      if (modeRef.current === 'nearby') {
        void loadNearbyStations(true)
      } else {
        void loadFavoriteDepartures(true)
      }
    }

    const startupTimer = window.setTimeout(() => {
      lifecycle.current?.start()
      setDisplayNowMs(Date.now())
      checkPwaUpdate()
    }, 0)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      window.clearTimeout(startupTimer)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [cancelActiveRequests, checkPwaUpdate, loadFavoriteDepartures, loadNearbyStations])

  const addStationToFavorites = useCallback((station: Station) => {
    setFavorites((current) => addFavorite(current, station))
  }, [])

  const removeStationFromFavorites = useCallback((stationId: string) => {
    setFavorites((current) => removeFavorite(current, stationId))
  }, [])

  const closeStationPicker = useCallback(() => {
    setPickerOpen(false)
  }, [])

  const closeSettings = useCallback(() => {
    setSettingsOpen(false)
  }, [])

  const changeMode = useCallback((nextMode: MonitorMode) => {
    settingsSearchLifecycle.current?.cancel()
    if (nextMode !== mode) {
      commitDepartureGroups([])
      setDepartureState('idle')
      setDisplayNowMs(0)
    }
    setMode(nextMode)
  }, [commitDepartureGroups, mode])

  const resetSettings = useCallback(() => {
    setSettings({ ...DEFAULT_APP_SETTINGS })
  }, [])

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-toolbar">
          <h1>Chemnitz Live</h1>
          <div className="toolbar-actions">
            <button
              ref={settingsButtonRef}
              className="icon-button"
              type="button"
              aria-label={settingsOpen ? 'Einstellungen schließen' : 'Einstellungen öffnen'}
              aria-expanded={settingsOpen}
              aria-controls="application-settings-panel"
              onClick={() => setSettingsOpen((current) => !current)}
            >
              <SettingsIcon />
            </button>
            <button
              className="icon-button"
              type="button"
              aria-label="Abfahrten aktualisieren"
              onClick={refreshCurrentMode}
            >
              <RefreshIcon />
            </button>
            {mode === 'favorites' && (
              <button
                className="icon-button"
                type="button"
                aria-label="Haltestelle zu Favoriten hinzufügen"
                onClick={() => setPickerOpen(true)}
              >
                <PlusIcon />
              </button>
            )}
          </div>
        </div>
      </header>

      {pwaUpdateSnapshot.state !== 'idle' &&
        pwaUpdateSnapshot.state !== 'checking' &&
        pwaUpdateSnapshot.state !== 'dismissed' &&
        pwaUpdateSnapshot.state !== 'reload-pending' && (
        <aside className="update-notice" role="status" aria-live="polite">
          <p>
            {pwaUpdateSnapshot.state === 'activating'
              ? 'Update wird angewendet …'
              : pwaUpdateSnapshot.state === 'failed'
                ? (pwaUpdateSnapshot.error ?? 'Update konnte nicht angewendet werden')
                : 'Neue Version verfügbar'}
          </p>
          <div className="update-notice-actions">
            {pwaUpdateSnapshot.state === 'activating' ? (
              <button type="button" disabled>
                Wird aktualisiert …
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (pwaUpdateSnapshot.waitingWorker !== null) {
                      void pwaUpdateLifecycle.activate(() => updateServiceWorker(true))
                    } else {
                      checkPwaUpdate(true)
                    }
                  }}
                >
                  {pwaUpdateSnapshot.state === 'failed' ? 'Erneut versuchen' : 'Jetzt aktualisieren'}
                </button>
                <button type="button" onClick={() => pwaUpdateLifecycle.dismiss()}>
                  Später
                </button>
              </>
            )}
          </div>
        </aside>
      )}

      <main className="app-main">
        <nav className="mode-navigation" aria-label="Anzeigemodus">
          <button type="button" className={`mode-button ${mode === 'nearby' ? 'mode-button-active' : ''}`} aria-pressed={mode === 'nearby'} onClick={() => changeMode('nearby')}>
            In meiner Nähe
          </button>
          <button type="button" className={`mode-button ${mode === 'favorites' ? 'mode-button-active' : ''}`} aria-pressed={mode === 'favorites'} onClick={() => changeMode('favorites')}>
            Favoriten
          </button>
        </nav>

        <SettingsPanel
          settings={settings}
          expanded={settingsOpen}
          triggerRef={settingsButtonRef}
          onChange={setSettings}
          onReset={resetSettings}
          onClose={closeSettings}
        />

        {mode === 'nearby' ? (
          <section className="mode-panel" aria-labelledby="nearby-heading">
            <h2 id="nearby-heading" className="sr-only">In meiner Nähe</h2>
            <div className="nearby-content">
              {nearbyState === 'loading-location' && <p role="status">Standort wird ermittelt …</p>}
              {nearbyState === 'loading-stations' && <p role="status">Haltestellen werden gesucht …</p>}
              {nearbyState === 'location-denied' && <div className="state-message" role="alert"><p>Standortzugriff verweigert</p><button type="button" onClick={() => void loadNearbyStations(false)}>Erneut versuchen</button></div>}
              {nearbyState === 'location-unavailable' && <div className="state-message" role="alert"><p>Standort nicht verfügbar</p><button type="button" onClick={() => void loadNearbyStations(false)}>Erneut versuchen</button></div>}
              {nearbyState === 'empty' && <div className="state-message"><p>Keine Haltestellen gefunden</p><button type="button" onClick={() => void loadNearbyStations(false)}>Erneut suchen</button></div>}
              {nearbyState === 'error' && <div className="state-message" role="alert"><p>Haltestellen konnten nicht geladen werden</p><button type="button" onClick={() => void loadNearbyStations(true)}>Erneut versuchen</button></div>}
            </div>
            {nearbyStations.length > 0 && (
              <DepartureGroups
                groups={departureGroups}
                state={departureState}
                referenceNowMs={displayNowMs}
                departureHorizonMinutes={settings.departureHorizonMinutes}
                platformGroupingEnabled={settings.platformGroupingEnabled}
                expandedStationIds={expandedStationIds}
                favoriteIds={favoriteIds}
                onToggleExpansion={(stationId) => setExpandedStationIds((current) => toggleExpandedStation(current, stationId))}
                onToggleFavorite={(station) => favoriteIds.has(station.id)
                  ? removeStationFromFavorites(station.id)
                  : addStationToFavorites(station)}
              />
            )}
          </section>
        ) : (
          <section className="mode-panel" aria-labelledby="favorites-heading">
            <h2 id="favorites-heading" className="sr-only">Favoriten</h2>
            {favorites.length === 0 ? (
              <div className="empty-mode-state">
                <p className="placeholder-message">Keine Favoriten gespeichert</p>
                <button type="button" onClick={() => setPickerOpen(true)}>Haltestelle hinzufügen</button>
              </div>
            ) : (
              <DepartureGroups
                groups={departureGroups}
                state={departureState}
                referenceNowMs={displayNowMs}
                departureHorizonMinutes={settings.departureHorizonMinutes}
                platformGroupingEnabled={settings.platformGroupingEnabled}
                expandedStationIds={expandedStationIds}
                favoriteIds={favoriteIds}
                onToggleExpansion={(stationId) => setExpandedStationIds((current) => toggleExpandedStation(current, stationId))}
                onToggleFavorite={(station) => removeStationFromFavorites(station.id)}
              />
            )}
          </section>
        )}

        {pickerOpen && (
          <div className="station-picker-backdrop">
            <StationPicker
              client={cvagClient}
              favoriteIds={favoriteIds}
              onAdd={addStationToFavorites}
              onClose={closeStationPicker}
            />
          </div>
        )}
      </main>

      <footer className="app-footer">
        <p>v{__APP_VERSION__} · {__BUILD_ID__}</p>
        {pwaUpdateSnapshot.state === 'dismissed' && (
          <button
            className="update-reopen-control"
            type="button"
            onClick={() => pwaUpdateLifecycle.reopen()}
          >
            Update anzeigen
          </button>
        )}
      </footer>
    </div>
  )
}

export default App
