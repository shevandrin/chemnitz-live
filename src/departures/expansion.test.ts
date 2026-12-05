import { describe, expect, it } from 'vitest'
import type { Departure } from '../domain/models'
import {
  getEffectiveStationHorizonMinutes,
  hasAdditionalDepartures,
  stationMembershipChanged,
  toggleExpandedStation,
} from './expansion'

const now = Date.UTC(2026, 0, 15, 11, 0)

function departure(id: string, minutes: number): Departure {
  return {
    id,
    stationId: 'CAG-18',
    line: '5',
    transportMode: 'tram',
    destination: 'Gablenz',
    platform: null,
    timing: { kind: 'realtime', departureAt: now + minutes * 60_000 },
  }
}

describe('station departure expansion', () => {
  it.each([
    [15, 45],
    [30, 60],
    [45, 75],
    [60, 90],
  ])('extends a %i-minute horizon to %i minutes', (globalHorizon, expected) => {
    expect(getEffectiveStationHorizonMinutes(globalHorizon, true)).toBe(expected)
  })

  it('does not exceed the 90-minute retained horizon', () => {
    expect(getEffectiveStationHorizonMinutes(60, true)).toBe(90)
  })

  it('detects additional returned departures within the extended horizon', () => {
    expect(hasAdditionalDepartures([departure('early', 30), departure('late', 45)], now, 30)).toBe(true)
    expect(hasAdditionalDepartures([departure('early', 30)], now, 30)).toBe(false)
  })

  it('removes expired departures from expansion eligibility', () => {
    expect(hasAdditionalDepartures([departure('expired', -1), departure('late', 45)], now, 30)).toBe(true)
    expect(hasAdditionalDepartures([departure('expired', -1)], now, 30)).toBe(false)
  })

  it.each([
    [30, false],
    [31, true],
    [60, true],
    [61, false],
    [75, false],
  ])('uses the inclusive 60-minute extended boundary for +%i minutes', (minutes, expected) => {
    expect(hasAdditionalDepartures([departure(`at-${minutes}`, minutes)], now, 30)).toBe(expected)
  })

  it('includes +75 minutes when the global horizon is 45 minutes', () => {
    expect(hasAdditionalDepartures([departure('at-75', 75)], now, 45)).toBe(true)
  })

  it('toggles station IDs independently', () => {
    const expanded = toggleExpandedStation(new Set(), 'CAG-18')
    const twoExpanded = toggleExpandedStation(expanded, 'CAG-75')

    expect(twoExpanded).toEqual(new Set(['CAG-18', 'CAG-75']))
    expect(toggleExpandedStation(twoExpanded, 'CAG-18')).toEqual(new Set(['CAG-75']))
  })

  it('detects membership changes but ignores station ordering', () => {
    expect(stationMembershipChanged(['CAG-18', 'CAG-75'], ['CAG-75', 'CAG-18'])).toBe(false)
    expect(stationMembershipChanged(['CAG-18'], ['CAG-18', 'CAG-75'])).toBe(true)
  })
})
