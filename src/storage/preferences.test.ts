import { describe, expect, it } from 'vitest'
import type { FavoriteStation } from '../domain/models'
import {
  DEFAULT_APP_SETTINGS,
  addFavorite,
  readAppSettings,
  readFavorites,
  readMonitorMode,
  removeFavorite,
  resetAppSettings,
  writeAppSettings,
  writeFavorites,
  writeMonitorMode,
} from './preferences'

function storage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  }
}

const station: FavoriteStation = {
  id: 'CAG-18',
  displayName: 'Tschaikowskistraße',
}

describe('local preferences', () => {
  it('stores and restores favorites with identifiers and names', () => {
    const preferences = storage()

    writeFavorites([station], preferences)

    expect(readFavorites(preferences)).toEqual([station])
  })

  it('prevents duplicate favorites and removes by station ID', () => {
    const preferences = storage()
    const once = addFavorite([], station, preferences)
    const twice = addFavorite(once, { ...station, displayName: 'Anderer Name' }, preferences)

    expect(twice).toEqual([station])
    expect(removeFavorite(twice, station.id, preferences)).toEqual([])
  })

  it('rejects malformed, invalid, duplicate, and unsupported stored entries', () => {
    const preferences = storage({
      'chemnitz-live:favorites:v1': JSON.stringify({
        version: 1,
        favorites: [
          station,
          station,
          { id: 'invalid', displayName: 'Ungültig' },
          { id: 'CAG-75', displayName: '' },
        ],
      }),
    })

    expect(readFavorites(preferences)).toEqual([station])

    preferences.setItem(
      'chemnitz-live:favorites:v1',
      JSON.stringify({ version: 2, favorites: [station] }),
    )
    expect(readFavorites(preferences)).toEqual([])
  })

  it('handles malformed and unavailable storage without throwing', () => {
    const malformed = storage({ 'chemnitz-live:favorites:v1': '{' })
    const unavailable = {
      getItem: () => {
        throw new Error('storage unavailable')
      },
      setItem: () => {
        throw new Error('storage unavailable')
      },
    }

    expect(readFavorites(malformed)).toEqual([])
    expect(readFavorites(unavailable)).toEqual([])
    expect(() => writeFavorites([station], unavailable)).not.toThrow()
    expect(() => writeMonitorMode('favorites', unavailable)).not.toThrow()
  })

  it('restores only valid persisted modes', () => {
    const preferences = storage()

    expect(readMonitorMode(preferences)).toBe('nearby')
    writeMonitorMode('favorites', preferences)
    expect(readMonitorMode(preferences)).toBe('favorites')
    preferences.setItem('chemnitz-live:mode:v1', 'invalid')
    expect(readMonitorMode(preferences)).toBe('nearby')
  })

  it('uses the documented defaults when settings are missing', () => {
    expect(readAppSettings(storage())).toEqual(DEFAULT_APP_SETTINGS)
  })

  it('stores and restores versioned application settings', () => {
    const preferences = storage()
    const settings = {
      nearbySearchMode: 'manual' as const,
      nearbyRadiusMeters: 1000,
      departureHorizonMinutes: 60 as const,
      platformGroupingEnabled: true,
    }

    writeAppSettings(settings, preferences)

    expect(readAppSettings(preferences)).toEqual(settings)
  })

  it('validates settings fields independently', () => {
    const preferences = storage({
      'chemnitz-live:settings:v1': JSON.stringify({
        version: 1,
        settings: {
          nearbySearchMode: 'manual',
          nearbyRadiusMeters: 350,
          departureHorizonMinutes: 60,
        },
      }),
    })

    expect(readAppSettings(preferences)).toEqual({
      nearbySearchMode: 'manual',
      nearbyRadiusMeters: 300,
      departureHorizonMinutes: 60,
      platformGroupingEnabled: false,
    })
  })

  it('falls back to defaults for malformed JSON and unknown versions', () => {
    const preferences = storage({ 'chemnitz-live:settings:v1': '{' })
    expect(readAppSettings(preferences)).toEqual(DEFAULT_APP_SETTINGS)

    preferences.setItem(
      'chemnitz-live:settings:v1',
      JSON.stringify({ version: 2, settings: { nearbyRadiusMeters: 1000 } }),
    )
    expect(readAppSettings(preferences)).toEqual(DEFAULT_APP_SETTINGS)
  })

  it('resets settings without changing favorites or monitor mode storage', () => {
    const preferences = storage()
    writeFavorites([station], preferences)
    writeMonitorMode('favorites', preferences)
    writeAppSettings(
      {
        nearbySearchMode: 'manual',
        nearbyRadiusMeters: 1000,
        departureHorizonMinutes: 60,
        platformGroupingEnabled: true,
      },
      preferences,
    )

    expect(resetAppSettings(preferences)).toEqual(DEFAULT_APP_SETTINGS)
    expect(readAppSettings(preferences)).toEqual(DEFAULT_APP_SETTINGS)
    expect(readFavorites(preferences)).toEqual([station])
    expect(readMonitorMode(preferences)).toBe('favorites')
  })

  it('handles unavailable storage without throwing', () => {
    const unavailable = {
      getItem: () => {
        throw new Error('storage unavailable')
      },
      setItem: () => {
        throw new Error('storage unavailable')
      },
    }

    expect(readAppSettings(unavailable)).toEqual(DEFAULT_APP_SETTINGS)
    expect(() => writeAppSettings(DEFAULT_APP_SETTINGS, unavailable)).not.toThrow()
    expect(resetAppSettings(unavailable)).toEqual(DEFAULT_APP_SETTINGS)
  })
})
