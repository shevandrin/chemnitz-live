import type {
  AppSettings,
  FavoriteStation,
  MonitorMode,
  NearbySearchMode,
} from '../domain/models'

const FAVORITES_KEY = 'chemnitz-live:favorites:v1'
const MODE_KEY = 'chemnitz-live:mode:v1'
const SETTINGS_KEY = 'chemnitz-live:settings:v1'

export const DEFAULT_APP_SETTINGS: AppSettings = {
  nearbySearchMode: 'automatic',
  nearbyRadiusMeters: 300,
  departureHorizonMinutes: 30,
  platformGroupingEnabled: false,
}

export const ALLOWED_NEARBY_RADIUS_METERS = [
  100,
  200,
  300,
  400,
  500,
  600,
  700,
  800,
  900,
  1000,
] as const

export const ALLOWED_DEPARTURE_HORIZON_MINUTES = [15, 30, 45, 60] as const

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

interface StoredFavorites {
  version: 1
  favorites: unknown
}

interface StoredAppSettings {
  version: 1
  settings: unknown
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

function isNearbySearchMode(value: unknown): value is NearbySearchMode {
  return value === 'automatic' || value === 'manual'
}

function isAllowedNearbyRadius(value: unknown): value is AppSettings['nearbyRadiusMeters'] {
  return (
    typeof value === 'number' &&
    ALLOWED_NEARBY_RADIUS_METERS.includes(value as (typeof ALLOWED_NEARBY_RADIUS_METERS)[number])
  )
}

function isAllowedDepartureHorizon(
  value: unknown,
): value is AppSettings['departureHorizonMinutes'] {
  return (
    typeof value === 'number' &&
    ALLOWED_DEPARTURE_HORIZON_MINUTES.includes(
      value as (typeof ALLOWED_DEPARTURE_HORIZON_MINUTES)[number],
    )
  )
}

function normalizeAppSettings(value: unknown): AppSettings {
  if (typeof value !== 'object' || value === null) {
    return { ...DEFAULT_APP_SETTINGS }
  }

  const raw = value as Record<string, unknown>
  return {
    nearbySearchMode: isNearbySearchMode(raw.nearbySearchMode)
      ? raw.nearbySearchMode
      : DEFAULT_APP_SETTINGS.nearbySearchMode,
    nearbyRadiusMeters: isAllowedNearbyRadius(raw.nearbyRadiusMeters)
      ? raw.nearbyRadiusMeters
      : DEFAULT_APP_SETTINGS.nearbyRadiusMeters,
    departureHorizonMinutes: isAllowedDepartureHorizon(raw.departureHorizonMinutes)
      ? raw.departureHorizonMinutes
      : DEFAULT_APP_SETTINGS.departureHorizonMinutes,
    platformGroupingEnabled:
      typeof raw.platformGroupingEnabled === 'boolean'
        ? raw.platformGroupingEnabled
        : DEFAULT_APP_SETTINGS.platformGroupingEnabled,
  }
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

export function readAppSettings(storage: StorageLike | undefined = getStorage()): AppSettings {
  if (storage === undefined) {
    return { ...DEFAULT_APP_SETTINGS }
  }

  try {
    const raw = storage.getItem(SETTINGS_KEY)
    if (raw === null) {
      return { ...DEFAULT_APP_SETTINGS }
    }

    const parsed: unknown = JSON.parse(raw)
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      (parsed as Partial<StoredAppSettings>).version !== 1
    ) {
      return { ...DEFAULT_APP_SETTINGS }
    }

    return normalizeAppSettings((parsed as Partial<StoredAppSettings>).settings)
  } catch {
    return { ...DEFAULT_APP_SETTINGS }
  }
}

export function writeAppSettings(
  settings: AppSettings,
  storage: StorageLike | undefined = getStorage(),
): void {
  if (storage === undefined) {
    return
  }

  try {
    const value: StoredAppSettings = {
      version: 1,
      settings: normalizeAppSettings(settings),
    }
    storage.setItem(SETTINGS_KEY, JSON.stringify(value))
  } catch {
    // Local preferences are optional and must never block the application.
  }
}

export function resetAppSettings(
  storage: StorageLike | undefined = getStorage(),
): AppSettings {
  const defaults = { ...DEFAULT_APP_SETTINGS }
  writeAppSettings(defaults, storage)
  return defaults
}
