import { describe, expect, it, vi } from 'vitest'
import type { CvagClient } from '../api/cvagClient'
import type { Departure, Station } from '../domain/models'
import { filterDeparturesWithinMinutes } from '../domain/time'
import {
  createDepartureLoadController,
  loadDeparturesForStations,
} from './loader'

const now = Date.UTC(2026, 0, 15, 11, 0)
const stations: Station[] = [
  { id: 'CAG-18', displayName: 'Tschaikowskistraße' },
  { id: 'CAG-75', displayName: 'Roter Turm' },
  { id: 'CAG-131', displayName: 'Zentralhaltestelle' },
]

function departure(
  id: string,
  stationId: string,
  departureAt: number | null,
  kind: 'realtime' | 'scheduled' | 'unknown' = 'realtime',
): Departure {
  return {
    id,
    stationId,
    line: '5',
    transportMode: 'tram',
    destination: 'Gablenz',
    platform: null,
    timing: { kind, departureAt } as Departure['timing'],
  }
}

function clientFor(
  getDepartures: CvagClient['getDepartures'],
): CvagClient {
  return {
    findStations: vi.fn(),
    getDepartures,
  }
}

describe('departure loading', () => {
  it('filters to 30 minutes and sorts each station chronologically', async () => {
    const client = clientFor(async (stationId) => ({
      now,
      departures: [
        departure('late', stationId, now + 10 * 60_000),
        departure('past', stationId, now - 60_000),
        departure('too-late', stationId, now + 31 * 60_000),
        departure('retained', stationId, now + 75 * 60_000),
        departure('early', stationId, now + 60_000),
        departure('unknown', stationId, null, 'unknown'),
        departure('scheduled', stationId, now + 5 * 60_000, 'scheduled'),
      ],
    }))

    const [group] = await loadDeparturesForStations(client, [stations[0]])

    expect(group.status).toBe('success')
    expect(group.departures.map(({ id }) => id)).toEqual([
      'early',
      'scheduled',
      'late',
    ])
    expect(group.departures[1].timing.kind).toBe('scheduled')
    expect(group.retainedDepartures.map(({ id }) => id)).toEqual([
      'early',
      'scheduled',
      'late',
      'too-late',
      'retained',
    ])
  })

  it('limits concurrent requests and avoids duplicate station requests', async () => {
    let active = 0
    let maximumActive = 0
    const getDepartures = vi.fn(async () => {
      active += 1
      maximumActive = Math.max(maximumActive, active)
      await new Promise((resolve) => setTimeout(resolve, 5))
      active -= 1
      return { now, departures: [] }
    })
    const client = clientFor(getDepartures)
    const duplicatedStations = [...stations, stations[0]]

    const groups = await loadDeparturesForStations(client, duplicatedStations, undefined, 2)

    expect(groups).toHaveLength(3)
    expect(maximumActive).toBe(2)
    expect(getDepartures).toHaveBeenCalledTimes(3)
  })

  it('preserves successful groups when one station fails', async () => {
    const client = clientFor(async (stationId) => {
      if (stationId === 'CAG-75') {
        throw new Error('station unavailable')
      }

      return { now, departures: [] }
    })

    const groups = await loadDeparturesForStations(client, stations.slice(0, 2))

    expect(groups.map(({ status }) => status)).toEqual(['success', 'error'])
    expect(groups[1].error).toBeInstanceOf(Error)
  })

  it('cancels the request cycle', async () => {
    const client = clientFor(
      (_stationId, signal) =>
        new Promise((_, reject) => {
          signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
        }),
    )
    const controller = new AbortController()
    const request = loadDeparturesForStations(client, stations, controller.signal)

    controller.abort()

    await expect(request).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('ignores obsolete controller results', async () => {
    let resolveFirst: ((value: { now: number; departures: Departure[] }) => void) | undefined
    const first = new Promise<{ now: number; departures: Departure[] }>((resolve) => {
      resolveFirst = resolve
    })
    const client = clientFor(
      vi.fn()
        .mockReturnValueOnce(first)
        .mockResolvedValueOnce({ now, departures: [] }),
    )
    const controller = createDepartureLoadController(client, 1)

    const obsolete = controller.load([stations[0]])
    const current = controller.load([stations[1]])
    resolveFirst?.({ now, departures: [] })

    await expect(current).resolves.toHaveLength(1)
    await expect(obsolete).resolves.toBeNull()
  })

  it('returns empty successful groups', async () => {
    const client = clientFor(async () => ({ now, departures: [] }))

    await expect(loadDeparturesForStations(client, [stations[0]])).resolves.toEqual([
      expect.objectContaining({ status: 'success', departures: [] }),
    ])
  })

  it('loads saved favorite stations without needing geolocation', async () => {
    const client = clientFor(async (stationId) => ({
      now,
      departures: [departure('favorite', stationId, now + 5 * 60_000)],
    }))

    const groups = await loadDeparturesForStations(client, [
      { id: 'CAG-18', displayName: 'Gespeicherte Haltestelle' },
    ])

    expect(groups[0].station.displayName).toBe('Gespeicherte Haltestelle')
    expect(groups[0].departures).toHaveLength(1)
  })

  it('re-filters retained departures locally without another API request', async () => {
    const getDepartures = vi.fn(async (stationId: string) => ({
      now,
      departures: [
        departure('within-default', stationId, now + 30 * 60_000),
        departure('within-extended', stationId, now + 60 * 60_000),
      ],
    }))
    const client = clientFor(getDepartures)
    const [group] = await loadDeparturesForStations(client, [stations[0]])

    expect(group.departures.map(({ id }) => id)).toEqual(['within-default'])
    expect(
      filterDeparturesWithinMinutes(group.retainedDepartures, now, 60).map(({ id }) => id),
    ).toEqual(['within-default', 'within-extended'])
    expect(getDepartures).toHaveBeenCalledOnce()
  })
})
