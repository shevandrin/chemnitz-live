import type { CvagClient } from '../api/cvagClient'
import type { Station } from '../domain/models'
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
): Promise<Station[]> {
  for (const distanceMeters of NEARBY_SEARCH_DISTANCES_METERS) {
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

export interface NearbySearchController {
  search(coordinates: LocationCoordinates): Promise<Station[] | null>
  cancel(): void
}

export function createNearbySearchController(
  client: CvagClient,
): NearbySearchController {
  let activeController: AbortController | null = null
  let requestId = 0

  return {
    async search(coordinates) {
      activeController?.abort()
      const controller = new AbortController()
      activeController = controller
      const currentRequestId = ++requestId

      try {
        const stations = await searchNearbyStations(
          client,
          coordinates,
          controller.signal,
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
