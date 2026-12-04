import { describe, expect, it, vi } from 'vitest'
import type { CvagClient, StationSearchBounds } from '../api/cvagClient'
import type { Station } from '../domain/models'
import { createNearbySearchController, searchNearbyStations } from './search'

const coordinates = { latitude: 50.83, longitude: 12.92 }

function clientWithResults(
  results: Station[][],
): CvagClient & { bounds: StationSearchBounds[] } {
  const bounds: StationSearchBounds[] = []
  return {
    bounds,
    findStations: vi.fn(async (searchBounds) => {
      bounds.push(searchBounds)
      return results.shift() ?? []
    }),
    getDepartures: vi.fn(),
  }
}

describe('nearby station search', () => {
  it('expands sequentially until a non-empty response', async () => {
    const client = clientWithResults([
      [],
      [],
      [
        { id: 'CAG-18', displayName: 'Tschaikowskistraße' },
        { id: 'CAG-18', displayName: 'Tschaikowskistraße' },
        { id: 'CAG-75', displayName: 'Roter Turm' },
      ],
    ])

    await expect(searchNearbyStations(client, coordinates)).resolves.toEqual([
      { id: 'CAG-18', displayName: 'Tschaikowskistraße' },
      { id: 'CAG-75', displayName: 'Roter Turm' },
    ])
    expect(client.findStations).toHaveBeenCalledTimes(3)
    expect(client.bounds[1].maxLat - client.bounds[1].minLat).toBeGreaterThan(
      client.bounds[0].maxLat - client.bounds[0].minLat,
    )
  })

  it('returns an empty result after three successful empty responses', async () => {
    const client = clientWithResults([[], [], []])

    await expect(searchNearbyStations(client, coordinates)).resolves.toEqual([])
    expect(client.findStations).toHaveBeenCalledTimes(3)
  })

  it('does not expand after an API error', async () => {
    const findStations = vi
      .fn()
      .mockRejectedValue(new Error('network down'))
    const client = { findStations, getDepartures: vi.fn() } as CvagClient

    await expect(searchNearbyStations(client, coordinates)).rejects.toThrow(
      'network down',
    )
    expect(findStations).toHaveBeenCalledOnce()
  })

  it('cancels the active search and ignores obsolete results', async () => {
    let resolveFirst: ((stations: Station[]) => void) | undefined
    const firstResult = new Promise<Station[]>((resolve) => {
      resolveFirst = resolve
    })
    const findStations = vi
      .fn()
      .mockReturnValueOnce(firstResult)
      .mockResolvedValueOnce([{ id: 'CAG-18', displayName: 'Rathausstraße' }])
    const client = { findStations, getDepartures: vi.fn() } as CvagClient
    const controller = createNearbySearchController(client)

    const obsolete = controller.search(coordinates)
    const current = controller.search(coordinates)
    resolveFirst?.([{ id: 'CAG-75', displayName: 'Roter Turm' }])

    await expect(current).resolves.toEqual([
      { id: 'CAG-18', displayName: 'Rathausstraße' },
    ])
    await expect(obsolete).resolves.toBeNull()
  })

  it('cancels a search through AbortSignal', async () => {
    const controller = new AbortController()
    const findStations = vi.fn(
      async (_bounds: StationSearchBounds, signal?: AbortSignal) => {
        await new Promise<void>((_, reject) => {
          signal?.addEventListener('abort', () => reject(new Error('cancelled')))
          if (signal?.aborted) {
            reject(new Error('cancelled'))
          }
        })
        return []
      },
    )
    const client = { findStations, getDepartures: vi.fn() } as CvagClient

    const search = searchNearbyStations(client, coordinates, controller.signal)
    controller.abort()

    await expect(search).rejects.toThrow('cancelled')
  })
})
