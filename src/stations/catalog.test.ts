import { describe, expect, it, vi } from 'vitest'
import type { CvagClient } from '../api/cvagClient'
import {
  CHEMNITZ_STATION_BOUNDS,
  filterStationsByName,
  loadStationCatalog,
} from './catalog'

const stations = [
  { id: 'CAG-18', displayName: 'Tschaikowskistraße' },
  { id: 'CAG-75', displayName: 'Roter Turm' },
  { id: 'CAG-131', displayName: 'Zentralhaltestelle' },
]

describe('station catalog', () => {
  it('loads the configured Chemnitz-wide bounds on demand and deduplicates IDs', async () => {
    const findStations = vi.fn(async () => [stations[0], stations[0], stations[1]])
    const client = {
      findStations,
      getDepartures: vi.fn(),
    } as CvagClient

    await expect(loadStationCatalog(client)).resolves.toEqual([stations[0], stations[1]])
    expect(findStations).toHaveBeenCalledWith(CHEMNITZ_STATION_BOUNDS, undefined)
    expect(findStations).toHaveBeenCalledOnce()
  })

  it('filters station names locally and keeps duplicate names by ID', () => {
    const duplicateName = { id: 'CAG-200', displayName: 'Roter Turm' }

    expect(filterStationsByName([...stations, duplicateName], '  roter  ')).toEqual([
      stations[1],
      duplicateName,
    ])
    expect(filterStationsByName(stations, '')).toEqual(stations)
  })
})
