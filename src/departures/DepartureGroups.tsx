import type { Station } from '../domain/models'
import {
  filterDeparturesWithinMinutes,
  formatDepartureTime,
  formatRemainingTime,
  getRemainingMinutes,
  sortDeparturesChronologically,
} from '../domain/time'
import { isDepartureGroupStale } from './freshness'
import {
  getEffectiveStationHorizonMinutes,
  hasAdditionalDepartures,
} from './expansion'
import type { DepartureStationGroup } from './loader'
import { groupDeparturesByPlatform } from './platformGrouping'
import { getTransportIndicator } from './transport'

export type DepartureViewState = 'idle' | 'loading' | 'ready' | 'error'

interface DepartureGroupsProps {
  groups: readonly DepartureStationGroup[]
  state: DepartureViewState
  referenceNowMs: number
  departureHorizonMinutes: number
  platformGroupingEnabled: boolean
  expandedStationIds: ReadonlySet<string>
  favoriteIds: ReadonlySet<string>
  onToggleFavorite: (station: Station) => void
  onToggleExpansion: (stationId: string) => void
}

function DepartureRow({
  departure,
  clockOffsetMs,
  referenceNowMs,
  showPlatform,
}: {
  departure: DepartureStationGroup['departures'][number]
  clockOffsetMs: number
  referenceNowMs: number
  showPlatform: boolean
}) {
  const departureAt = departure.timing.departureAt
  const remaining = formatRemainingTime(departureAt, referenceNowMs + clockOffsetMs)
  const remainingMinutes = getRemainingMinutes(departureAt, referenceNowMs + clockOffsetMs)
  const absoluteTime = formatDepartureTime(departureAt)

  if (remaining === null || remainingMinutes === null || absoluteTime === null) {
    return null
  }

  const isRealtime = departure.timing.kind === 'realtime'
  const timingLabel = isRealtime ? 'Echtzeit bestätigt' : 'Planzeit – nicht bestätigt'
  const transportIndicator = getTransportIndicator(departure.transportMode)
  const platform = departure.platform?.trim()

  return (
    <li className="departure-row">
      <span className="departure-line"><span className="sr-only">Linie </span>{departure.line}</span>
      <span className="departure-destination">
        <span>{departure.destination}</span>
        <span className="departure-meta">
          <span
            className="transport-indicator"
            role="img"
            aria-label={transportIndicator.label}
          >
            {transportIndicator.letter}
          </span>
          <span
            className={`departure-meta-icon ${isRealtime ? 'timing-realtime' : 'timing-scheduled'}`}
            role="img"
            aria-label={timingLabel}
          >
            {isRealtime ? '●' : '◌'}
          </span>
          {showPlatform && platform && (
            <span>Bahnsteig {platform}</span>
          )}
        </span>
      </span>
      <span className="departure-time">
        <span className="remaining-value">
          {remaining === 'Jetzt' ? <strong>Jetzt</strong> : <><strong>{remainingMinutes}</strong><small className="remaining-unit">min</small></>}
        </span>
        <small className="absolute-time">{absoluteTime}</small>
      </span>
    </li>
  )
}

export function DepartureGroups({
  groups,
  state,
  referenceNowMs,
  departureHorizonMinutes,
  platformGroupingEnabled,
  expandedStationIds,
  favoriteIds,
  onToggleFavorite,
  onToggleExpansion,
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
        const isExpanded = expandedStationIds.has(group.station.id)
        const effectiveHorizon = getEffectiveStationHorizonMinutes(
          departureHorizonMinutes,
          isExpanded,
        )
        const canExpand = hasAdditionalDepartures(
          group.retainedDepartures,
          referenceNowMs + (group.clockOffsetMs ?? 0),
          departureHorizonMinutes,
        )
        const visibleDepartures = sortDeparturesChronologically(
          filterDeparturesWithinMinutes(
            group.retainedDepartures,
            referenceNowMs + (group.clockOffsetMs ?? 0),
            effectiveHorizon,
          ),
        )
        const platformGrouping = platformGroupingEnabled
          ? groupDeparturesByPlatform(visibleDepartures)
          : null

        return (
          <section className="station-card" key={group.station.id}>
            <header className="station-card-header">
              <h3>{group.station.displayName}</h3>
              <button
                className="favorite-toggle"
                type="button"
                aria-pressed={favoriteIds.has(group.station.id)}
                aria-label={`${group.station.displayName} ${favoriteIds.has(group.station.id) ? 'aus Favoriten entfernen' : 'zu Favoriten hinzufügen'}`}
                onClick={() => onToggleFavorite(group.station)}
              >
                <span aria-hidden="true">{favoriteIds.has(group.station.id) ? '★' : '☆'}</span>
              </button>
            </header>
            {group.status === 'error' && group.retainedDepartures.length === 0 && (
              <p role="alert">Abfahrten konnten nicht geladen werden</p>
            )}
            {group.status === 'error' && group.retainedDepartures.length > 0 && (
              <p className="stale-message" role="alert">
                Aktualisierung fehlgeschlagen – gespeicherte Daten werden angezeigt
              </p>
            )}
            {groupStale && group.status !== 'error' && group.retainedDepartures.length > 0 && (
              <p className="stale-message">Daten möglicherweise veraltet</p>
            )}
            {group.status !== 'error' && visibleDepartures.length === 0 && (
              <div className="led-display led-display-empty">
                <p role="status">Keine Abfahrten in den nächsten {departureHorizonMinutes} Minuten</p>
              </div>
            )}
            {group.status === 'error' && group.retainedDepartures.length > 0 && visibleDepartures.length === 0 && (
              <p>Keine aktuellen Abfahrten in den nächsten {departureHorizonMinutes} Minuten</p>
            )}
            {visibleDepartures.length > 0 && (
              <div
                className="led-display"
                role="region"
                aria-label={`Abfahrten ab ${group.station.displayName}`}
              >
                <div className="led-columns" aria-hidden="true">
                  <span>Linie</span>
                  <span>Richtung</span>
                  <span>Abfahrt</span>
                </div>
                {platformGrouping?.grouped ? (
                  <div className="platform-groups">
                    {platformGrouping.groups.map((platformGroup, index) => {
                      const heading = platformGroup.platform === null
                        ? 'Ohne Steigangabe'
                        : `Steig ${platformGroup.platform}`
                      const headingId = `${group.station.id}-platform-${index}`

                      return (
                        <section
                          className="platform-group"
                          key={platformGroup.platform ?? 'unknown'}
                          aria-labelledby={headingId}
                        >
                          <h4 id={headingId}>{heading}</h4>
                          <ul className="departure-list">
                            {platformGroup.departures.map((departure) => (
                              <DepartureRow
                                key={departure.id}
                                departure={departure}
                                clockOffsetMs={group.clockOffsetMs ?? 0}
                                referenceNowMs={referenceNowMs}
                                showPlatform={false}
                              />
                            ))}
                          </ul>
                        </section>
                      )
                    })}
                  </div>
                ) : (
                  <ul className="departure-list">
                    {visibleDepartures.map((departure) => (
                      <DepartureRow
                        key={departure.id}
                        departure={departure}
                        clockOffsetMs={group.clockOffsetMs ?? 0}
                        referenceNowMs={referenceNowMs}
                        showPlatform
                      />
                    ))}
                  </ul>
                )}
              </div>
            )}
            {(canExpand || isExpanded) && (
              <button
                className="station-expansion-button"
                type="button"
                aria-expanded={isExpanded}
                aria-label={`${group.station.displayName} ${isExpanded ? 'weniger Abfahrten anzeigen' : '30 Minuten mehr anzeigen'}`}
                onClick={() => onToggleExpansion(group.station.id)}
              >
                <span aria-hidden="true">{isExpanded ? '⌃' : '⌄'}</span>
                {isExpanded ? 'Weniger anzeigen' : '+30 min anzeigen'}
              </button>
            )}
            <p className="station-update">
              {group.status === 'success' && !groupStale && group.lastSuccessfulAtMs !== null && (
                <span className="fresh-indicator" role="img" aria-label="Daten aktuell">●</span>
              )}
              {group.lastSuccessfulAtMs === null
                ? 'Noch keine erfolgreiche Aktualisierung'
                : `Aktualisiert um ${formatDepartureTime(group.lastSuccessfulAtMs)}`}
            </p>
          </section>
        )
      })}
    </div>
  )
}
