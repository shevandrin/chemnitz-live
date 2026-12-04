import type { TransportMode } from '../domain/models'
import { formatDepartureTime, formatRemainingTime } from '../domain/time'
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
  if (state === 'loading') {
    return <p role="status">Abfahrten werden geladen …</p>
  }

  if (state === 'error') {
    return <p role="alert">Abfahrten konnten nicht geladen werden</p>
  }

  if (state !== 'ready') {
    return null
  }

  return (
    <div className="departure-groups">
      {groups.map((group) => (
        <section className="station-group" key={group.station.id}>
          <h3>{group.station.displayName}</h3>
          {group.status === 'error' ? (
            <p role="alert">Abfahrten konnten nicht geladen werden</p>
          ) : group.departures.length === 0 ? (
            <p>Keine Abfahrten in den nächsten 30 Minuten</p>
          ) : (
            <ul className="departure-list">
              {group.departures.map((departure) => (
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
      ))}
    </div>
  )
}
