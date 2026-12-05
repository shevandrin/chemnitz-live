import type { Departure } from './models'

const MINUTE_IN_MILLISECONDS = 60_000

export const DEFAULT_DEPARTURE_WINDOW_MINUTES = 30
export const MAX_EFFECTIVE_DEPARTURE_WINDOW_MINUTES = 90
export const SUPPORTED_DEPARTURE_HORIZON_MINUTES = [15, 30, 45, 60] as const

function isValidDepartureTimestamp(departureAtMs: number | null): departureAtMs is number {
  return departureAtMs !== null && Number.isFinite(departureAtMs)
}

/**
 * Returns the offset to add to a client timestamp to approximate server time.
 */
export function calculateServerClockOffset(
  serverNowMs: number,
  clientReceivedAtMs: number,
): number {
  return serverNowMs - clientReceivedAtMs
}

/**
 * Returns whole minutes remaining, never below zero.
 * Rounding up keeps a departure 20 seconds away in the current minute bucket.
 */
export function getRemainingMinutes(
  departureAtMs: number | null,
  nowMs: number,
): number | null {
  if (!isValidDepartureTimestamp(departureAtMs)) {
    return null
  }

  return Math.max(0, Math.ceil((departureAtMs - nowMs) / MINUTE_IN_MILLISECONDS))
}

export function formatDepartureTime(departureAtMs: number | null): string | null {
  if (!isValidDepartureTimestamp(departureAtMs)) {
    return null
  }

  return new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(departureAtMs))
}

export function formatRemainingTime(
  departureAtMs: number | null,
  nowMs: number,
): string | null {
  const remainingMinutes = getRemainingMinutes(departureAtMs, nowMs)

  if (remainingMinutes === null) {
    return null
  }

  if (
    isValidDepartureTimestamp(departureAtMs) &&
    departureAtMs > nowMs &&
    departureAtMs - nowMs < MINUTE_IN_MILLISECONDS
  ) {
    return 'Jetzt'
  }

  return `${remainingMinutes} Min.`
}

export function removePastDepartures(
  departures: readonly Departure[],
  nowMs: number,
): Departure[] {
  return departures.filter(({ timing }) => {
    return isValidDepartureTimestamp(timing.departureAt) && timing.departureAt >= nowMs
  })
}

export function filterDeparturesWithinNext30Minutes(
  departures: readonly Departure[],
  nowMs: number,
): Departure[] {
  return filterDeparturesWithinMinutes(
    departures,
    nowMs,
    DEFAULT_DEPARTURE_WINDOW_MINUTES,
  )
}

export function filterDeparturesWithinMinutes(
  departures: readonly Departure[],
  nowMs: number,
  horizonMinutes: number,
): Departure[] {
  if (
    !Number.isFinite(horizonMinutes) ||
    horizonMinutes <= 0 ||
    horizonMinutes > MAX_EFFECTIVE_DEPARTURE_WINDOW_MINUTES
  ) {
    throw new RangeError('Der Abfahrtshorizont ist ungültig.')
  }

  const windowEndMs = nowMs + horizonMinutes * MINUTE_IN_MILLISECONDS

  return removePastDepartures(departures, nowMs).filter(({ timing }) => {
    return isValidDepartureTimestamp(timing.departureAt) && timing.departureAt <= windowEndMs
  })
}

export function sortDeparturesChronologically(
  departures: readonly Departure[],
): Departure[] {
  return [...departures].sort((first, second) => {
    const firstDepartureAt = first.timing.departureAt
    const secondDepartureAt = second.timing.departureAt

    const firstHasTimestamp = isValidDepartureTimestamp(firstDepartureAt)
    const secondHasTimestamp = isValidDepartureTimestamp(secondDepartureAt)

    if (!firstHasTimestamp && !secondHasTimestamp) {
      return 0
    }

    if (!firstHasTimestamp) {
      return 1
    }

    if (!secondHasTimestamp) {
      return -1
    }

    return firstDepartureAt - secondDepartureAt
  })
}

export function isStaleData(
  lastSuccessfulAtMs: number | null,
  nowMs: number,
  staleAfterMs: number,
): boolean {
  if (lastSuccessfulAtMs === null) {
    return true
  }

  return nowMs - lastSuccessfulAtMs >= staleAfterMs
}
