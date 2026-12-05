import type { Departure } from '../domain/models'
import {
  filterDeparturesWithinMinutes,
  MAX_EFFECTIVE_DEPARTURE_WINDOW_MINUTES,
} from '../domain/time'

export const STATION_HORIZON_EXTENSION_MINUTES = 30

export function getEffectiveStationHorizonMinutes(
  globalHorizonMinutes: number,
  expanded: boolean,
): number {
  if (!expanded) {
    return globalHorizonMinutes
  }

  return Math.min(
    globalHorizonMinutes + STATION_HORIZON_EXTENSION_MINUTES,
    MAX_EFFECTIVE_DEPARTURE_WINDOW_MINUTES,
  )
}

export function hasAdditionalDepartures(
  retainedDepartures: readonly Departure[],
  nowMs: number,
  globalHorizonMinutes: number,
): boolean {
  const globalIds = new Set(
    filterDeparturesWithinMinutes(
      retainedDepartures,
      nowMs,
      globalHorizonMinutes,
    ).map(({ id }) => id),
  )
  const extendedDepartures = filterDeparturesWithinMinutes(
    retainedDepartures,
    nowMs,
    getEffectiveStationHorizonMinutes(globalHorizonMinutes, true),
  )

  return extendedDepartures.some(({ id }) => !globalIds.has(id))
}

export function toggleExpandedStation(
  expandedStationIds: ReadonlySet<string>,
  stationId: string,
): Set<string> {
  const next = new Set(expandedStationIds)

  if (next.has(stationId)) {
    next.delete(stationId)
  } else {
    next.add(stationId)
  }

  return next
}

export function stationMembershipChanged(
  previousStationIds: readonly string[],
  nextStationIds: readonly string[],
): boolean {
  if (previousStationIds.length !== nextStationIds.length) {
    return true
  }

  const previous = new Set(previousStationIds)
  return nextStationIds.some((stationId) => !previous.has(stationId))
}
