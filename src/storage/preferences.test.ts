import { describe, expect, it } from 'vitest'
import type { FavoriteStation } from '../domain/models'
import {
  addFavorite,
  readFavorites,
  readMonitorMode,
  removeFavorite,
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
})
