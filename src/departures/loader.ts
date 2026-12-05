import type { CvagClient } from '../api/cvagClient'
import type { Departure, Station } from '../domain/models'
import {
  calculateServerClockOffset,
  MAX_EFFECTIVE_DEPARTURE_WINDOW_MINUTES,
  filterDeparturesWithinNext30Minutes,
  filterDeparturesWithinMinutes,
  sortDeparturesChronologically,
} from '../domain/time'

export const DEFAULT_DEPARTURE_CONCURRENCY = 3

export type DepartureStationStatus = 'success' | 'error'

export interface DepartureStationGroup {
  station: Station
  departures: Departure[]
  retainedDepartures: Departure[]
  status: DepartureStationStatus
  error: unknown | null
  clockOffsetMs: number | null
  lastSuccessfulAtMs: number | null
}

function uniqueStations(stations: readonly Station[]): Station[] {
  const seen = new Set<string>()

  return stations.filter((station) => {
    if (seen.has(station.id)) {
      return false
    }

    seen.add(station.id)
    return true
  })
}

async function loadStationDepartures(
  client: CvagClient,
  station: Station,
  signal: AbortSignal,
): Promise<DepartureStationGroup> {
  const response = await client.getDepartures(station.id, signal)
  const receivedAtMs = Date.now()
  const clockOffsetMs = calculateServerClockOffset(response.now, receivedAtMs)
  const nowMs = Date.now() + clockOffsetMs
  const retainedDepartures = sortDeparturesChronologically(
    filterDeparturesWithinMinutes(
      response.departures,
      nowMs,
      MAX_EFFECTIVE_DEPARTURE_WINDOW_MINUTES,
    ),
  )

  return {
    station,
    departures: filterDeparturesWithinNext30Minutes(retainedDepartures, nowMs),
    retainedDepartures,
    status: 'success',
    error: null,
    clockOffsetMs,
    lastSuccessfulAtMs: Date.now(),
  }
}

export async function loadDeparturesForStations(
  client: CvagClient,
  stations: readonly Station[],
  signal?: AbortSignal,
  concurrency = DEFAULT_DEPARTURE_CONCURRENCY,
): Promise<DepartureStationGroup[]> {
  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError('Die Abfahrtsparallelität muss positiv sein.')
  }

  const unique = uniqueStations(stations)
  const results: DepartureStationGroup[] = []
  let nextIndex = 0

  const loadNext = async (): Promise<void> => {
    while (nextIndex < unique.length) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError')
      }

      const index = nextIndex++
      const station = unique[index]

      try {
        results[index] = await loadStationDepartures(client, station, signal ?? new AbortController().signal)
      } catch (error) {
        if (signal?.aborted) {
          throw error
        }

        results[index] = {
          station,
          departures: [],
          retainedDepartures: [],
          status: 'error',
          error,
          clockOffsetMs: null,
          lastSuccessfulAtMs: null,
        }
      }
    }
  }

  const workerCount = Math.min(concurrency, unique.length)
  await Promise.all(Array.from({ length: workerCount }, () => loadNext()))

  return results.filter((result): result is DepartureStationGroup => result !== undefined)
}

export interface DepartureLoadController {
  load(stations: readonly Station[]): Promise<DepartureStationGroup[] | null>
  cancel(): void
}

export function createDepartureLoadController(
  client: CvagClient,
  concurrency = DEFAULT_DEPARTURE_CONCURRENCY,
): DepartureLoadController {
  let activeController: AbortController | null = null
  let requestId = 0

  return {
    async load(stations) {
      activeController?.abort()
      const controller = new AbortController()
      activeController = controller
      const currentRequestId = ++requestId

      try {
        const groups = await loadDeparturesForStations(
          client,
          stations,
          controller.signal,
          concurrency,
        )

        return currentRequestId === requestId ? groups : null
      } catch (error) {
        if (currentRequestId !== requestId) {
          return null
        }

        throw error
      } finally {
        if (currentRequestId === requestId) {
          activeController = null
        }
      }
    },
    cancel() {
      requestId += 1
      activeController?.abort()
      activeController = null
    },
  }
}
