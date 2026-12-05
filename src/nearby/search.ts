import type { CvagClient } from '../api/cvagClient'
import type { AppSettings, Station } from '../domain/models'
import type { LocationCoordinates } from '../geolocation/geolocation'
import { boundsForDistance } from './geo'

export const NEARBY_SEARCH_DISTANCES_METERS = [300, 500, 1000] as const

function deduplicateStations(stations: Station[]): Station[] {
  const seen = new Set<string>()

  return stations.filter((station) => {
    if (seen.has(station.id)) {
      return false
    }

    seen.add(station.id)
    return true
  })
}

export async function searchNearbyStations(
  client: CvagClient,
  coordinates: LocationCoordinates,
  signal?: AbortSignal,
  settings?: Pick<AppSettings, 'nearbySearchMode' | 'nearbyRadiusMeters'>,
): Promise<Station[]> {
  const distances = getSearchDistances(settings)

  for (const distanceMeters of distances) {
    const stations = await client.findStations(
      boundsForDistance(
        coordinates.latitude,
        coordinates.longitude,
        distanceMeters,
      ),
      signal,
    )
    const uniqueStations = deduplicateStations(stations)

    if (uniqueStations.length > 0) {
      return uniqueStations
    }
  }

  return []
}

function getSearchDistances(
  settings?: Pick<AppSettings, 'nearbySearchMode' | 'nearbyRadiusMeters'>,
): readonly number[] {
  if (settings?.nearbySearchMode !== 'manual') {
    return NEARBY_SEARCH_DISTANCES_METERS
  }

  const radiusMeters = settings.nearbyRadiusMeters
  if (
    !Number.isInteger(radiusMeters) ||
    radiusMeters < 100 ||
    radiusMeters > 1000 ||
    radiusMeters % 100 !== 0
  ) {
    throw new RangeError('Ungültiger manueller Suchradius.')
  }

  return [radiusMeters]
}

export interface NearbySearchController {
  search(
    coordinates: LocationCoordinates,
    settings?: Pick<AppSettings, 'nearbySearchMode' | 'nearbyRadiusMeters'>,
  ): Promise<Station[] | null>
  cancel(): void
}

export function createNearbySearchController(
  client: CvagClient,
): NearbySearchController {
  let activeController: AbortController | null = null
  let requestId = 0

  return {
    async search(coordinates, settings) {
      activeController?.abort()
      const controller = new AbortController()
      activeController = controller
      const currentRequestId = ++requestId

      try {
        const stations = await searchNearbyStations(
          client,
          coordinates,
          controller.signal,
          settings,
        )

        return currentRequestId === requestId ? stations : null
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
