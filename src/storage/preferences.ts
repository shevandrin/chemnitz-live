import type { FavoriteStation, MonitorMode } from '../domain/models'

const FAVORITES_KEY = 'chemnitz-live:favorites:v1'
const MODE_KEY = 'chemnitz-live:mode:v1'

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

interface StoredFavorites {
  version: 1
  favorites: unknown
}

function getStorage(): StorageLike | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined
  } catch {
    return undefined
  }
}

function isFavoriteStation(value: unknown): value is FavoriteStation {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Record<string, unknown>).id === 'string' &&
    /^[A-Za-z0-9]+-\d+$/.test((value as Record<string, unknown>).id as string) &&
    typeof (value as Record<string, unknown>).displayName === 'string' &&
    ((value as Record<string, unknown>).displayName as string).trim().length > 0
  )
}

function normalizeFavorites(value: unknown): FavoriteStation[] {
  let rawFavorites: unknown

  if (Array.isArray(value)) {
    rawFavorites = value
  } else if (typeof value === 'object' && value !== null) {
    const stored = value as Partial<StoredFavorites>
    rawFavorites = stored.version === 1 ? stored.favorites : undefined
  }

  if (!Array.isArray(rawFavorites)) {
    return []
  }

  const seen = new Set<string>()
  return rawFavorites.filter((favorite): favorite is FavoriteStation => {
    if (!isFavoriteStation(favorite) || seen.has(favorite.id)) {
      return false
    }

    seen.add(favorite.id)
    return true
  })
}

export function readFavorites(storage: StorageLike | undefined = getStorage()): FavoriteStation[] {
  if (storage === undefined) {
    return []
  }

  try {
    const raw = storage.getItem(FAVORITES_KEY)
    return raw === null ? [] : normalizeFavorites(JSON.parse(raw) as unknown)
  } catch {
    return []
  }
}

export function writeFavorites(
  favorites: readonly FavoriteStation[],
  storage: StorageLike | undefined = getStorage(),
): void {
  if (storage === undefined) {
    return
  }

  try {
    const value: StoredFavorites = { version: 1, favorites: normalizeFavorites(favorites) }
    storage.setItem(FAVORITES_KEY, JSON.stringify(value))
  } catch {
    // Local preferences are optional and must never block the application.
  }
}

export function addFavorite(
  favorites: readonly FavoriteStation[],
  station: FavoriteStation,
  storage?: StorageLike,
): FavoriteStation[] {
  const next = favorites.some(({ id }) => id === station.id)
    ? [...favorites]
    : [...favorites, station]
  writeFavorites(next, storage)
  return next
}

export function removeFavorite(
  favorites: readonly FavoriteStation[],
  stationId: string,
  storage?: StorageLike,
): FavoriteStation[] {
  const next = favorites.filter(({ id }) => id !== stationId)
  writeFavorites(next, storage)
  return next
}

export function readMonitorMode(storage: StorageLike | undefined = getStorage()): MonitorMode {
  if (storage === undefined) {
    return 'nearby'
  }

  try {
    const value = storage.getItem(MODE_KEY)
    return value === 'favorites' || value === 'nearby' ? value : 'nearby'
  } catch {
    return 'nearby'
  }
}

export function writeMonitorMode(
  mode: MonitorMode,
  storage: StorageLike | undefined = getStorage(),
): void {
  try {
    storage?.setItem(MODE_KEY, mode)
  } catch {
    // Local preferences are optional and must never block the application.
  }
}
