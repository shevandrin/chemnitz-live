import { useCallback, useEffect, useRef, useState } from 'react'
import { createCvagClient, CvagApiError } from './api/cvagClient'
import {
  createGeolocationAdapter,
  GeolocationAdapterError,
} from './geolocation/geolocation'
import type { MonitorMode, Station } from './domain/models'
import { createNearbySearchController } from './nearby/search'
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
  const [mode, setMode] = useState<MonitorMode>('nearby')
  const [nearbyState, setNearbyState] = useState<NearbyViewState>(
    'loading-location',
  )
  const [stations, setStations] = useState<Station[]>([])
  const requestVersion = useRef(0)
  const searchController = useRef(createNearbySearchController(cvagClient))

  const cancelNearbySearch = useCallback(() => {
    requestVersion.current += 1
    searchController.current.cancel()
  }, [])

  const loadNearbyStations = useCallback(async () => {
    const version = ++requestVersion.current
    searchController.current.cancel()
    setStations([])
    setNearbyState('loading-location')

    try {
      const coordinates = await geolocation.getCurrentPosition()

      if (version !== requestVersion.current) {
        return
      }

      setNearbyState('loading-stations')
      const result = await searchController.current.search(coordinates)

      if (version !== requestVersion.current || result === null) {
        return
      }

      setStations(result)
      setNearbyState(result.length > 0 ? 'ready' : 'empty')
    } catch (error) {
      if (version !== requestVersion.current) {
        return
      }

      if (error instanceof GeolocationAdapterError) {
        setNearbyState(
          error.kind === 'denied'
            ? 'location-denied'
            : 'location-unavailable',
        )
        return
      }

      if (error instanceof CvagApiError || error instanceof Error) {
        setNearbyState('error')
      }
    }
  }, [])

  useEffect(() => {
    if (mode !== 'nearby') {
      cancelNearbySearch()
      return
    }

    const startupTimer = window.setTimeout(() => {
      void loadNearbyStations()
    }, 0)

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void loadNearbyStations()
      } else {
        cancelNearbySearch()
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      window.clearTimeout(startupTimer)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      cancelNearbySearch()
    }
  }, [cancelNearbySearch, loadNearbyStations, mode])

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
              {stations.map((station) => (
                <li key={station.id}>{station.displayName}</li>
              ))}
            </ul>
          </>
        )
    }
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <p className="app-kicker">Chemnitz</p>
        <h1>Chemnitz Live</h1>
        <p className="app-description">
          Abfahrten in deiner Nähe auf einen Blick.
        </p>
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
          </section>
        ) : (
          <section className="mode-panel" aria-labelledby="favorites-heading">
            <div className="section-heading">
              <p className="section-label">Aktueller Modus</p>
              <h2 id="favorites-heading">Favoriten</h2>
            </div>
            <p className="placeholder-message">
              Favoriten werden in einem späteren Schritt verfügbar.
            </p>
          </section>
        )}
      </main>

      <footer className="app-footer">
        <p>Abfahrtsmonitor für den öffentlichen Nahverkehr in Chemnitz.</p>
      </footer>
    </div>
  )
}

export default App
