import type { CvagClient } from '../api/cvagClient'
import type { Station } from '../domain/models'

export const CHEMNITZ_STATION_BOUNDS = {
  minLat: 50.7,
  maxLat: 50.9,
  minLon: 12.7,
  maxLon: 13.15,
} as const

export function deduplicateStations(stations: readonly Station[]): Station[] {
  const seen = new Set<string>()

  return stations.filter((station) => {
    if (seen.has(station.id)) {
      return false
    }

    seen.add(station.id)
    return true
  })
}

export function filterStationsByName(
  stations: readonly Station[],
  query: string,
): Station[] {
  const normalizedQuery = query.trim().toLocaleLowerCase('de-DE')

  if (normalizedQuery === '') {
    return [...stations]
  }

  return stations.filter((station) =>
    station.displayName.toLocaleLowerCase('de-DE').includes(normalizedQuery),
  )
}

export async function loadStationCatalog(
  client: CvagClient,
  signal?: AbortSignal,
): Promise<Station[]> {
  return deduplicateStations(
    await client.findStations(CHEMNITZ_STATION_BOUNDS, signal),
  )
}
