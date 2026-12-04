import type { StationSearchBounds } from '../api/cvagClient'

const METERS_PER_DEGREE_LATITUDE = 111_320
const MIN_LONGITUDE_COSINE = 1e-6

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function boundsForDistance(
  latitude: number,
  longitude: number,
  distanceMeters: number,
): StationSearchBounds {
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    !Number.isFinite(distanceMeters) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180 ||
    distanceMeters <= 0
  ) {
    throw new RangeError('Ungültige Koordinaten oder Suchentfernung.')
  }

  const latitudeDelta = distanceMeters / METERS_PER_DEGREE_LATITUDE
  const longitudeCosine = Math.abs(Math.cos((latitude * Math.PI) / 180))
  const longitudeDelta =
    longitudeCosine < MIN_LONGITUDE_COSINE
      ? 180
      : distanceMeters / (METERS_PER_DEGREE_LATITUDE * longitudeCosine)

  return {
    minLat: clamp(latitude - latitudeDelta, -90, 90),
    maxLat: clamp(latitude + latitudeDelta, -90, 90),
    minLon: clamp(longitude - longitudeDelta, -180, 180),
    maxLon: clamp(longitude + longitudeDelta, -180, 180),
  }
}
