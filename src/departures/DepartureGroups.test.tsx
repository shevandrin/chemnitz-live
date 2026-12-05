import { describe, expect, it } from 'vitest'
import type { Station } from '../domain/models'
import { isDepartureGroupStale } from './freshness'
import type { DepartureStationGroup } from './loader'

const station: Station = { id: 'CAG-18', displayName: 'Testhaltestelle' }

function group(
  status: DepartureStationGroup['status'],
  lastSuccessfulAtMs: number | null,
): DepartureStationGroup {
  return {
    station,
    departures: [],
    retainedDepartures: [],
    status,
    error: status === 'error' ? new Error('test') : null,
    clockOffsetMs: 0,
    lastSuccessfulAtMs,
  }
}

describe('station freshness', () => {
  it('evaluates freshness independently for each station', () => {
    const now = 1_000_000

    expect(isDepartureGroupStale(group('success', now - 10_000), now)).toBe(false)
    expect(isDepartureGroupStale(group('success', now - 120_001), now)).toBe(true)
    expect(isDepartureGroupStale(group('error', now - 10_000), now)).toBe(true)
  })
})
