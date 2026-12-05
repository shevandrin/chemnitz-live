import { useEffect, useMemo, useRef, useState } from 'react'
import { CvagApiError, type CvagClient } from '../api/cvagClient'
import type { Station } from '../domain/models'
import { filterStationsByName, loadStationCatalog } from './catalog'

interface StationPickerProps {
  client: CvagClient
  favoriteIds: ReadonlySet<string>
  onAdd: (station: Station) => void
  onClose: () => void
}

export function StationPicker({
  client,
  favoriteIds,
  onAdd,
  onClose,
}: StationPickerProps) {
  const [query, setQuery] = useState('')
  const [stations, setStations] = useState<Station[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'empty' | 'error'>('loading')
  const dialogRef = useRef<HTMLElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null

    closeButtonRef.current?.focus()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
        return
      }

      if (event.key !== 'Tab') {
        return
      }

      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input, select, textarea, [href], [tabindex]:not([tabindex="-1"])',
      )

      if (focusable === undefined || focusable.length === 0) {
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      previousFocus?.focus()
    }
  }, [onClose])

  useEffect(() => {
    const controller = new AbortController()
    void loadStationCatalog(client, controller.signal)
      .then((result) => {
        setStations(result)
        setState(result.length > 0 ? 'ready' : 'empty')
      })
      .catch((error: unknown) => {
        if (error instanceof CvagApiError && error.kind === 'cancelled') {
          return
        }
        if (error instanceof DOMException && error.name === 'AbortError') {
          return
        }
        setState('error')
      })

    return () => controller.abort()
  }, [client])

  const filteredStations = useMemo(
    () => filterStationsByName(stations, query),
    [query, stations],
  )

  return (
    <section
      className="station-picker"
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="station-picker-heading"
    >
      <div className="picker-header">
        <h3 id="station-picker-heading">Haltestelle auswählen</h3>
        <button ref={closeButtonRef} type="button" onClick={onClose} aria-label="Haltestellenauswahl schließen">
          Schließen
        </button>
      </div>
      <label htmlFor="station-search">Haltestelle suchen</label>
      <input
        id="station-search"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Name der Haltestelle"
      />
      {state === 'loading' && <p role="status">Haltestellen werden geladen …</p>}
      {state === 'error' && (
        <p role="alert">Haltestellen konnten nicht geladen werden</p>
      )}
      {state === 'empty' && <p>Keine Haltestellen gefunden</p>}
      {state === 'ready' && filteredStations.length === 0 && (
        <p>Keine passende Haltestelle gefunden</p>
      )}
      {state === 'ready' && filteredStations.length > 0 && (
        <ul className="picker-list">
          {filteredStations.map((station) => {
            const isFavorite = favoriteIds.has(station.id)

            return (
              <li key={station.id}>
                <span>{station.displayName}</span>
                <button
                  type="button"
                  disabled={isFavorite}
                  aria-label={`${station.displayName} ${isFavorite ? 'ist bereits Favorit' : 'zu Favoriten hinzufügen'}`}
                  onClick={() => onAdd(station)}
                >
                  {isFavorite ? 'Bereits Favorit' : 'Hinzufügen'}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
