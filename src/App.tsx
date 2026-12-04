import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createCvagClient } from './api/cvagClient'
import {
  createGeolocationAdapter,
  GeolocationAdapterError,
} from './geolocation/geolocation'
import type { FavoriteStation, MonitorMode, Station } from './domain/models'
import { createNearbySearchController } from './nearby/search'
import {
  createDepartureLoadController,
  type DepartureStationGroup,
} from './departures/loader'
import { DepartureGroups, type DepartureViewState } from './departures/DepartureGroups'
import {
  addFavorite,
  readFavorites,
  readMonitorMode,
  removeFavorite,
  writeMonitorMode,
} from './storage/preferences'
import { StationPicker } from './stations/StationPicker'
import { formatDepartureTime } from './domain/time'
import {
  COUNTDOWN_INTERVAL_MS,
  DEPARTURE_POLL_INTERVAL_MS,
  getBackoffDelayMs,
} from './refresh/policy'
import { createRefreshLifecycle, type RefreshLifecycle } from './refresh/lifecycle'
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

function App() {
  const [mode, setMode] = useState<MonitorMode>(() => readMonitorMode())
  const [favorites, setFavorites] = useState<FavoriteStation[]>(() => readFavorites())
  const [nearbyState, setNearbyState] = useState<NearbyViewState>('loading-location')
  const [nearbyStations, setNearbyStations] = useState<Station[]>([])
  const [departureGroups, setDepartureGroups] = useState<DepartureStationGroup[]>([])
  const [departureState, setDepartureState] = useState<DepartureViewState>('idle')
  const [displayNowMs, setDisplayNowMs] = useState(0)
  const [lastSuccessfulUpdateAt, setLastSuccessfulUpdateAt] = useState<number | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const requestVersion = useRef(0)
  const nearbyController = useRef(createNearbySearchController(cvagClient))
  const departureController = useRef(createDepartureLoadController(cvagClient))
  const departureGroupsRef = useRef<DepartureStationGroup[]>([])
  const nearbyStationsRef = useRef(nearbyStations)
  const favoritesRef = useRef(favorites)
  const modeRef = useRef(mode)
  const refreshInFlight = useRef(false)
  const backoffFailureCount = useRef(0)
  const automaticRefreshRef = useRef<() => void>(() => undefined)
  const countdownUpdateRef = useRef<() => void>(() => undefined)
  const lifecycle = useRef<RefreshLifecycle | null>(null)
  const favoriteIds = useMemo(
    () => new Set(favorites.map((favorite) => favorite.id)),
    [favorites],
  )

  useEffect(() => {
    nearbyStationsRef.current = nearbyStations
    favoritesRef.current = favorites
    modeRef.current = mode
  }, [favorites, mode, nearbyStations])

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
    setLastSuccessfulUpdateAt(null)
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
          setLastSuccessfulUpdateAt(Date.now())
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
    async (preserveDepartures = true) => {
      clearPollTimer()
      const version = ++requestVersion.current
      nearbyController.current.cancel()
      departureController.current.cancel()
      if (!preserveDepartures) {
        resetDepartureState()
      }
      setNearbyState('loading-location')

      try {
        const coordinates = await geolocation.getCurrentPosition()

        if (version !== requestVersion.current) {
          return
        }

        setNearbyState('loading-stations')
        const result = await nearbyController.current.search(coordinates)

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
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        lifecycle.current?.handleVisibilityChange()
        cancelActiveRequests()
        return
      }

      lifecycle.current?.handleVisibilityChange()
      setDisplayNowMs(Date.now())
      if (modeRef.current === 'nearby') {
        void loadNearbyStations(true)
      } else {
        void loadFavoriteDepartures(true)
      }
    }

    const startupTimer = window.setTimeout(() => {
      lifecycle.current?.start()
      setDisplayNowMs(Date.now())
    }, 0)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      window.clearTimeout(startupTimer)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [cancelActiveRequests, loadFavoriteDepartures, loadNearbyStations])

  const addStationToFavorites = useCallback((station: Station) => {
    setFavorites((current) => addFavorite(current, station))
  }, [])

  const removeStationFromFavorites = useCallback((stationId: string) => {
    setFavorites((current) => removeFavorite(current, stationId))
  }, [])

  const changeMode = useCallback((nextMode: MonitorMode) => {
    if (nextMode !== mode) {
      commitDepartureGroups([])
      setDepartureState('idle')
      setDisplayNowMs(0)
    }
    setMode(nextMode)
  }, [commitDepartureGroups, mode])

  const updatedLabel = lastSuccessfulUpdateAt === null
    ? null
    : formatDepartureTime(lastSuccessfulUpdateAt)

  return (
    <div className="app-shell">
      <header className="app-header">
        <p className="app-kicker">Chemnitz</p>
        <h1>Chemnitz Live</h1>
        <p className="app-description">Abfahrten in deiner Nähe auf einen Blick.</p>
      </header>

      <main className="app-main">
        <nav className="mode-navigation" aria-label="Anzeigemodus">
          <button type="button" className={`mode-button ${mode === 'nearby' ? 'mode-button-active' : ''}`} aria-pressed={mode === 'nearby'} onClick={() => changeMode('nearby')}>
            In meiner Nähe
          </button>
          <button type="button" className={`mode-button ${mode === 'favorites' ? 'mode-button-active' : ''}`} aria-pressed={mode === 'favorites'} onClick={() => changeMode('favorites')}>
            Favoriten
          </button>
        </nav>

        {mode === 'nearby' ? (
          <section className="mode-panel" aria-labelledby="nearby-heading">
            <div className="section-heading">
              <p className="section-label">Aktueller Modus</p>
              <h2 id="nearby-heading">In meiner Nähe</h2>
            </div>
            <div className="nearby-content">
              {nearbyState === 'loading-location' && <p role="status">Standort wird ermittelt …</p>}
              {nearbyState === 'loading-stations' && <p role="status">Haltestellen werden gesucht …</p>}
              {nearbyState === 'location-denied' && <div className="state-message" role="alert"><p>Standortzugriff verweigert</p><button type="button" onClick={() => void loadNearbyStations(false)}>Erneut versuchen</button></div>}
              {nearbyState === 'location-unavailable' && <div className="state-message" role="alert"><p>Standort nicht verfügbar</p><button type="button" onClick={() => void loadNearbyStations(false)}>Erneut versuchen</button></div>}
              {nearbyState === 'empty' && <div className="state-message"><p>Keine Haltestellen gefunden</p><button type="button" onClick={() => void loadNearbyStations(false)}>Erneut suchen</button></div>}
              {nearbyState === 'error' && <div className="state-message" role="alert"><p>Haltestellen konnten nicht geladen werden</p><button type="button" onClick={() => void loadNearbyStations(true)}>Erneut versuchen</button></div>}
              {nearbyStations.length > 0 && <ul className="station-list">
                {nearbyStations.map((station) => {
                  const isFavorite = favoriteIds.has(station.id)
                  return <li key={station.id}><span>{station.displayName}</span><button type="button" aria-label={`${station.displayName} ${isFavorite ? 'aus Favoriten entfernen' : 'zu Favoriten hinzufügen'}`} onClick={() => isFavorite ? removeStationFromFavorites(station.id) : addStationToFavorites(station)}>{isFavorite ? 'Favorit entfernen' : 'Zu Favoriten'}</button></li>
                })}
              </ul>}
            </div>
            <div className="mode-actions">
              <button type="button" onClick={() => setPickerOpen(true)}>Haltestelle auswählen</button>
              {nearbyStations.length > 0 && <button type="button" onClick={() => void loadNearbyStations(true)}>Aktualisieren</button>}
            </div>
            {nearbyStations.length > 0 && <DepartureGroups groups={departureGroups} state={departureState} referenceNowMs={displayNowMs} />}
          </section>
        ) : (
          <section className="mode-panel" aria-labelledby="favorites-heading">
            <div className="section-heading">
              <p className="section-label">Aktueller Modus</p>
              <h2 id="favorites-heading">Favoriten</h2>
            </div>
            <div className="mode-actions">
              <button type="button" onClick={() => setPickerOpen(true)}>Haltestelle hinzufügen</button>
              {favorites.length > 0 && <button type="button" onClick={() => void loadFavoriteDepartures(true)}>Aktualisieren</button>}
            </div>
            {favorites.length === 0 ? <p className="placeholder-message">Keine Favoriten gespeichert</p> : <DepartureGroups groups={departureGroups} state={departureState} referenceNowMs={displayNowMs} />}
            {favorites.length > 0 && <ul className="favorite-list">
              {favorites.map((favorite) => <li key={favorite.id}><span>{favorite.displayName}</span><button type="button" aria-label={`${favorite.displayName} aus Favoriten entfernen`} onClick={() => removeStationFromFavorites(favorite.id)}>Entfernen</button></li>)}
            </ul>}
          </section>
        )}

        {updatedLabel !== null && <p className="update-information">Aktualisiert um {updatedLabel}</p>}
        {pickerOpen && <StationPicker client={cvagClient} favoriteIds={favoriteIds} onAdd={addStationToFavorites} onClose={() => setPickerOpen(false)} />}
      </main>

      <footer className="app-footer"><p>Abfahrtsmonitor für den öffentlichen Nahverkehr in Chemnitz.</p></footer>
    </div>
  )
}

export default App
