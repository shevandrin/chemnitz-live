import type { TransportMode } from '../domain/models'
import {
  filterDeparturesWithinNext30Minutes,
  formatDepartureTime,
  formatRemainingTime,
  sortDeparturesChronologically,
} from '../domain/time'
import { isDepartureGroupStale } from './freshness'
import type { DepartureStationGroup } from './loader'

export type DepartureViewState = 'idle' | 'loading' | 'ready' | 'error'

interface DepartureGroupsProps {
  groups: readonly DepartureStationGroup[]
  state: DepartureViewState
  referenceNowMs: number
}

function transportModeLabel(mode: TransportMode): string {
  switch (mode) {
    case 'bus':
      return 'Bus'
    case 'tram':
      return 'Straßenbahn'
    case 'train':
      return 'Zug'
    case 'ferry':
      return 'Fähre'
    default:
      return 'Verkehrsmittel unbekannt'
  }
}

function DepartureRow({
  departure,
  clockOffsetMs,
  referenceNowMs,
}: {
  departure: DepartureStationGroup['departures'][number]
  clockOffsetMs: number
  referenceNowMs: number
}) {
  const departureAt = departure.timing.departureAt
  const remaining = formatRemainingTime(departureAt, referenceNowMs + clockOffsetMs)
  const absoluteTime = formatDepartureTime(departureAt)

  if (remaining === null || absoluteTime === null) {
    return null
  }

  const timingLabel =
    departure.timing.kind === 'realtime'
      ? 'Echtzeit'
      : 'Planzeit – nicht bestätigt'

  return (
    <li className="departure-row">
      <div className="departure-primary">
        <strong>{remaining}</strong>
        <span>{departure.line}</span>
      </div>
      <div className="departure-details">
        <span>{departure.destination}</span>
        <span>{transportModeLabel(departure.transportMode)}</span>
        <span>{absoluteTime} Uhr</span>
        <span>{timingLabel}</span>
        {departure.platform !== null && <span>Bahnsteig {departure.platform}</span>}
      </div>
    </li>
  )
}

export function DepartureGroups({
  groups,
  state,
  referenceNowMs,
}: DepartureGroupsProps) {
  if (state === 'loading' && groups.length === 0) {
    return <p role="status">Abfahrten werden geladen …</p>
  }

  if (state === 'error') {
    return <p role="alert">Abfahrten konnten nicht geladen werden</p>
  }

  if (state !== 'ready' && state !== 'loading') {
    return null
  }

  return (
    <div className="departure-groups">
      {state === 'loading' && <p role="status">Wird aktualisiert …</p>}
      {groups.map((group) => {
        const groupStale = isDepartureGroupStale(group, referenceNowMs)
        const visibleDepartures = sortDeparturesChronologically(
          filterDeparturesWithinNext30Minutes(
            group.departures,
            referenceNowMs + (group.clockOffsetMs ?? 0),
          ),
        )

        return (
          <section className="station-group" key={group.station.id}>
            <h3>{group.station.displayName}</h3>
            {group.status === 'error' && group.departures.length === 0 && (
              <p role="alert">Abfahrten konnten nicht geladen werden</p>
            )}
            {group.status === 'error' && group.departures.length > 0 && (
              <p className="stale-message" role="alert">
                Aktualisierung fehlgeschlagen – gespeicherte Daten werden angezeigt
              </p>
            )}
            {groupStale && group.status !== 'error' && group.departures.length > 0 && (
              <p className="stale-message">Daten möglicherweise veraltet</p>
            )}
            {group.status !== 'error' && visibleDepartures.length === 0 && (
              <p>Keine Abfahrten in den nächsten 30 Minuten</p>
            )}
            {group.status === 'error' && group.departures.length > 0 && visibleDepartures.length === 0 && (
              <p>Keine aktuellen Abfahrten in den nächsten 30 Minuten</p>
            )}
            {visibleDepartures.length > 0 && (
              <ul className="departure-list">
                {visibleDepartures.map((departure) => (
                  <DepartureRow
                    key={departure.id}
                    departure={departure}
                    clockOffsetMs={group.clockOffsetMs ?? 0}
                    referenceNowMs={referenceNowMs}
                  />
                ))}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}
