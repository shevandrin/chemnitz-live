import { describe, expect, it } from 'vitest'
import type { Departure } from '../domain/models'
import { groupDeparturesByPlatform } from './platformGrouping'

const now = Date.UTC(2026, 0, 15, 11, 0)

function departure(
  id: string,
  departureAt: number,
  platform: string | null,
): Departure {
  return {
    id,
    stationId: 'CAG-131',
    line: '5',
    transportMode: 'tram',
    destination: 'Gablenz',
    platform,
    timing: { kind: 'realtime', departureAt },
  }
}

function groupPlatforms(result: ReturnType<typeof groupDeparturesByPlatform>) {
  return result.groups.map(({ platform }) => platform)
}

describe('groupDeparturesByPlatform', () => {
  it('returns an empty flat group for an empty departure list', () => {
    const result = groupDeparturesByPlatform([])

    expect(result).toEqual({
      grouped: false,
      groups: [{ platform: null, departures: [] }],
    })
  })

  it('preserves a flat chronological list when all platforms are missing', () => {
    const departures = [
      departure('late', now + 2 * 60_000, null),
      departure('whitespace', now + 3 * 60_000, '   '),
      departure('early', now + 1 * 60_000, null),
    ]

    const result = groupDeparturesByPlatform(departures)

    expect(result.grouped).toBe(false)
    expect(groupPlatforms(result)).toEqual([null])
    expect(result.groups[0].departures.map(({ id }) => id)).toEqual([
      'early',
      'late',
      'whitespace',
    ])
  })

  it('groups known platforms and places unknown departures last', () => {
    const result = groupDeparturesByPlatform([
      departure('unknown', now + 1 * 60_000, null),
      departure('platform-3b', now + 4 * 60_000, '3B'),
      departure('platform-1', now + 5 * 60_000, '1'),
      departure('platform-3a', now + 2 * 60_000, ' 3A '),
      departure('empty', now + 3 * 60_000, ''),
    ])

    expect(result.grouped).toBe(true)
    expect(groupPlatforms(result)).toEqual(['1', '3A', '3B', null])
    expect(result.groups.at(-1)?.departures.map(({ id }) => id)).toEqual([
      'unknown',
      'empty',
    ])
  })

  it('uses natural numeric ordering for platform identifiers', () => {
    const result = groupDeparturesByPlatform([
      departure('11', now + 1 * 60_000, '11'),
      departure('3b', now + 2 * 60_000, '3B'),
      departure('9', now + 3 * 60_000, '9'),
      departure('2', now + 4 * 60_000, '2'),
      departure('1', now + 5 * 60_000, '1'),
    ])

    expect(groupPlatforms(result)).toEqual(['1', '2', '3B', '9', '11'])
  })

  it('preserves unfamiliar non-empty identifiers and normalizes whitespace', () => {
    const result = groupDeparturesByPlatform([
      departure('unknown-platform', now + 1 * 60_000, 'West'),
      departure('numeric-platform', now + 2 * 60_000, ' 12 '),
      departure('same-platform', now + 3 * 60_000, 'West'),
    ])

    expect(groupPlatforms(result)).toEqual(['12', 'West'])
    expect(result.groups[1].departures).toHaveLength(2)
  })

  it('sorts each group chronologically without dropping or duplicating departures', () => {
    const departures = [
      departure('platform-1-late', now + 5 * 60_000, '1'),
      departure('platform-2', now + 2 * 60_000, '2'),
      departure('platform-1-early', now + 1 * 60_000, '1'),
      departure('unknown', now + 3 * 60_000, null),
    ]

    const result = groupDeparturesByPlatform(departures)
    const resultIds = result.groups.flatMap((group) =>
      group.departures.map(({ id }) => id),
    )

    expect(result.groups[0].departures.map(({ id }) => id)).toEqual([
      'platform-1-early',
      'platform-1-late',
    ])
    expect(new Set(resultIds)).toEqual(new Set(departures.map(({ id }) => id)))
    expect(resultIds).toHaveLength(departures.length)
  })

  it('does not mutate the input array and returns deterministic results', () => {
    const departures = [
      departure('late', now + 2 * 60_000, '3B'),
      departure('early', now + 1 * 60_000, '1'),
    ]
    const original = [...departures]

    const first = groupDeparturesByPlatform(departures)
    const second = groupDeparturesByPlatform(departures)

    expect(departures).toEqual(original)
    expect(first).toEqual(second)
  })

  it('supports a single platform without creating empty groups', () => {
    const result = groupDeparturesByPlatform([
      departure('one', now + 1 * 60_000, '5A'),
      departure('two', now + 2 * 60_000, '5A'),
    ])

    expect(groupPlatforms(result)).toEqual(['5A'])
    expect(result.groups[0].departures).toHaveLength(2)
  })
})
