import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createCvagClient, CvagApiError } from './api/cvagClient'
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
import './App.css'

type NearbyViewState =
  | 'loading-location'
  | 'loading-stations'
  | 'ready'
  | 'empty'
  | 'location-denied'
  | 'location-unavailable'
  | 'error'

const cvagClient = createCvagClient()
const geolocation = createGeolocationAdapter()

function App() {
  const [mode, setMode] = useState<MonitorMode>(() => readMonitorMode())
  const [favorites, setFavorites] = useState<FavoriteStation[]>(() => readFavorites())
  const [nearbyState, setNearbyState] = useState<NearbyViewState>('loading-location')
  const [nearbyStations, setNearbyStations] = useState<Station[]>([])
  const [departureGroups, setDepartureGroups] = useState<DepartureStationGroup[]>([])
  const [departureState, setDepartureState] = useState<DepartureViewState>('idle')
  const [departureReferenceNowMs, setDepartureReferenceNowMs] = useState(0)
  const [pickerOpen, setPickerOpen] = useState(false)
  const requestVersion = useRef(0)
  const nearbyController = useRef(createNearbySearchController(cvagClient))
  const departureController = useRef(createDepartureLoadController(cvagClient))
  const favoriteIds = useMemo(
    () => new Set(favorites.map((favorite) => favorite.id)),
    [favorites],
  )

  useEffect(() => {
    writeMonitorMode(mode)
  }, [mode])

  const cancelActiveRequests = useCallback(() => {
    requestVersion.current += 1
    nearbyController.current.cancel()
    departureController.current.cancel()
  }, [])

  const resetDepartureState = useCallback(() => {
    setDepartureGroups([])
    setDepartureState('idle')
    setDepartureReferenceNowMs(0)
  }, [])

  const loadNearbyStations = useCallback(async () => {
    const version = ++requestVersion.current
    nearbyController.current.cancel()
    departureController.current.cancel()
    setNearbyStations([])
    resetDepartureState()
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
      setNearbyState(result.length > 0 ? 'ready' : 'empty')

      if (result.length === 0) {
        return
      }

      setDepartureState('loading')
      const groups = await departureController.current.load(result)

      if (version !== requestVersion.current || groups === null) {
        return
      }

      setDepartureGroups(groups)
      setDepartureReferenceNowMs(Date.now())
      setDepartureState('ready')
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

      setNearbyState(error instanceof CvagApiError || error instanceof Error ? 'error' : 'error')
    }
  }, [resetDepartureState])

  const loadFavoriteDepartures = useCallback(async () => {
    const version = ++requestVersion.current
    nearbyController.current.cancel()
    departureController.current.cancel()
    setNearbyStations([])
    resetDepartureState()

    if (favorites.length === 0) {
      setDepartureState('ready')
      return
    }

    setDepartureState('loading')

    try {
      const groups = await departureController.current.load(favorites)

      if (version !== requestVersion.current || groups === null) {
        return
      }

      setDepartureGroups(groups)
      setDepartureReferenceNowMs(Date.now())
      setDepartureState('ready')
    } catch {
      if (version === requestVersion.current) {
        setDepartureState('error')
      }
    }
  }, [favorites, resetDepartureState])

  useEffect(() => {
    if (mode !== 'nearby') {
      return
    }

    const startupTimer = window.setTimeout(() => {
      void loadNearbyStations()
    }, 0)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void loadNearbyStations()
      } else {
        cancelActiveRequests()
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      window.clearTimeout(startupTimer)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      cancelActiveRequests()
    }
  }, [cancelActiveRequests, loadNearbyStations, mode])

  useEffect(() => {
    if (mode !== 'favorites') {
      return
    }

    const startupTimer = window.setTimeout(() => {
      void loadFavoriteDepartures()
    }, 0)

    return () => {
      window.clearTimeout(startupTimer)
      cancelActiveRequests()
    }
  }, [cancelActiveRequests, loadFavoriteDepartures, mode])

  const addStationToFavorites = useCallback((station: Station) => {
    setFavorites((current) => addFavorite(current, station))
  }, [])

  const removeStationFromFavorites = useCallback((stationId: string) => {
    setFavorites((current) => removeFavorite(current, stationId))
  }, [])

  const renderNearbyContent = () => {
    switch (nearbyState) {
      case 'loading-location':
        return <p role="status">Standort wird ermittelt …</p>
      case 'loading-stations':
        return <p role="status">Haltestellen werden gesucht …</p>
      case 'location-denied':
        return (
          <div className="state-message" role="alert">
            <p>Standortzugriff verweigert</p>
            <button type="button" onClick={() => void loadNearbyStations()}>
              Erneut versuchen
            </button>
          </div>
        )
      case 'location-unavailable':
        return (
          <div className="state-message" role="alert">
            <p>Standort nicht verfügbar</p>
            <button type="button" onClick={() => void loadNearbyStations()}>
              Erneut versuchen
            </button>
          </div>
        )
      case 'empty':
        return (
          <div className="state-message">
            <p>Keine Haltestellen gefunden</p>
            <button type="button" onClick={() => void loadNearbyStations()}>
              Erneut suchen
            </button>
          </div>
        )
      case 'error':
        return (
          <div className="state-message" role="alert">
            <p>Haltestellen konnten nicht geladen werden</p>
            <button type="button" onClick={() => void loadNearbyStations()}>
              Erneut versuchen
            </button>
          </div>
        )
      case 'ready':
        return (
          <>
            <p className="supporting-message">
              Haltestellen werden ohne Entfernungssortierung angezeigt.
            </p>
            <ul className="station-list">
              {nearbyStations.map((station) => {
                const isFavorite = favoriteIds.has(station.id)

                return (
                  <li key={station.id}>
                    <span>{station.displayName}</span>
                    <button
                      type="button"
                      aria-label={`${station.displayName} ${isFavorite ? 'aus Favoriten entfernen' : 'zu Favoriten hinzufügen'}`}
                      onClick={() =>
                        isFavorite
                          ? removeStationFromFavorites(station.id)
                          : addStationToFavorites(station)
                      }
                    >
                      {isFavorite ? 'Favorit entfernen' : 'Zu Favoriten'}
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )
    }
  }

  const renderFavoritesContent = () => {
    if (favorites.length === 0) {
      return <p>Keine Favoriten gespeichert</p>
    }

    return (
      <DepartureGroups
        groups={departureGroups}
        state={departureState}
        referenceNowMs={departureReferenceNowMs}
      />
    )
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <p className="app-kicker">Chemnitz</p>
        <h1>Chemnitz Live</h1>
        <p className="app-description">Abfahrten in deiner Nähe auf einen Blick.</p>
      </header>

      <main className="app-main">
        <nav className="mode-navigation" aria-label="Anzeigemodus">
          <button
            type="button"
            className={`mode-button ${mode === 'nearby' ? 'mode-button-active' : ''}`}
            aria-pressed={mode === 'nearby'}
            onClick={() => setMode('nearby')}
          >
            In meiner Nähe
          </button>
          <button
            type="button"
            className={`mode-button ${mode === 'favorites' ? 'mode-button-active' : ''}`}
            aria-pressed={mode === 'favorites'}
            onClick={() => setMode('favorites')}
          >
            Favoriten
          </button>
        </nav>

        {mode === 'nearby' ? (
          <section className="mode-panel" aria-labelledby="nearby-heading">
            <div className="section-heading">
              <p className="section-label">Aktueller Modus</p>
              <h2 id="nearby-heading">In meiner Nähe</h2>
            </div>
            <div className="nearby-content">{renderNearbyContent()}</div>
            <div className="mode-actions">
              <button type="button" onClick={() => setPickerOpen(true)}>
                Haltestelle auswählen
              </button>
              {nearbyState === 'ready' && nearbyStations.length > 0 && (
                <button type="button" onClick={() => void loadNearbyStations()}>
                  Aktualisieren
                </button>
              )}
            </div>
            {nearbyState === 'ready' && nearbyStations.length > 0 && (
              <DepartureGroups
                groups={departureGroups}
                state={departureState}
                referenceNowMs={departureReferenceNowMs}
              />
            )}
          </section>
        ) : (
          <section className="mode-panel" aria-labelledby="favorites-heading">
            <div className="section-heading">
              <p className="section-label">Aktueller Modus</p>
              <h2 id="favorites-heading">Favoriten</h2>
            </div>
            <div className="mode-actions">
              <button type="button" onClick={() => setPickerOpen(true)}>
                Haltestelle hinzufügen
              </button>
              {favorites.length > 0 && (
                <button type="button" onClick={() => void loadFavoriteDepartures()}>
                  Aktualisieren
                </button>
              )}
            </div>
            <div className="favorites-content">{renderFavoritesContent()}</div>
            {favorites.length > 0 && (
              <ul className="favorite-list">
                {favorites.map((favorite) => (
                  <li key={favorite.id}>
                    <span>{favorite.displayName}</span>
                    <button
                      type="button"
                      aria-label={`${favorite.displayName} aus Favoriten entfernen`}
                      onClick={() => removeStationFromFavorites(favorite.id)}
                    >
                      Entfernen
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {pickerOpen && (
          <StationPicker
            client={cvagClient}
            favoriteIds={favoriteIds}
            onAdd={addStationToFavorites}
            onClose={() => setPickerOpen(false)}
          />
        )}
      </main>

      <footer className="app-footer">
        <p>Abfahrtsmonitor für den öffentlichen Nahverkehr in Chemnitz.</p>
      </footer>
    </div>
  )
}

export default App
