import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { Station } from '../domain/models'
import { isDepartureGroupStale } from './freshness'
import type { DepartureStationGroup } from './loader'
import { DepartureGroups } from './DepartureGroups'

const station: Station = { id: 'CAG-18', displayName: 'Testhaltestelle' }

function group(
  status: DepartureStationGroup['status'],
  lastSuccessfulAtMs: number | null,
  retainedDepartures: DepartureStationGroup['retainedDepartures'] = [],
): DepartureStationGroup {
  return {
    station,
    departures: [...retainedDepartures],
    retainedDepartures,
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

describe('departure horizon presentation', () => {
  it('filters retained departures locally without changing the loader data', () => {
    const now = Date.UTC(2026, 0, 15, 11, 0)
    const retainedDepartures = [
      {
        id: 'early',
        stationId: station.id,
        line: '5',
        transportMode: 'tram' as const,
        destination: 'Gablenz',
        platform: null,
        timing: { kind: 'realtime' as const, departureAt: now + 20 * 60_000 },
      },
      {
        id: 'extended',
        stationId: station.id,
        line: 'C13',
        transportMode: 'citybahn' as const,
        destination: 'Hauptbahnhof',
        platform: null,
        timing: { kind: 'scheduled' as const, departureAt: now + 50 * 60_000 },
      },
    ]
    const markup = renderToStaticMarkup(
      <DepartureGroups
        groups={[group('success', now, retainedDepartures)]}
        state="ready"
        referenceNowMs={now}
        departureHorizonMinutes={60}
        expandedStationIds={new Set()}
        favoriteIds={new Set()}
        onToggleFavorite={vi.fn()}
        onToggleExpansion={vi.fn()}
      />,
    )

    expect(markup).toContain('Gablenz')
    expect(markup).toContain('Hauptbahnhof')
    expect(markup).toContain('50')
  })

  it('shows expansion and collapse controls with station-specific accessible names', () => {
    const now = Date.UTC(2026, 0, 15, 11, 0)
    const retainedDepartures = [
      {
        id: 'extended',
        stationId: station.id,
        line: '5',
        transportMode: 'tram' as const,
        destination: 'Gablenz',
        platform: null,
        timing: { kind: 'realtime' as const, departureAt: now + 50 * 60_000 },
      },
    ]
    const collapsedMarkup = renderToStaticMarkup(
      <DepartureGroups
        groups={[group('success', now, retainedDepartures)]}
        state="ready"
        referenceNowMs={now}
        departureHorizonMinutes={30}
        expandedStationIds={new Set()}
        favoriteIds={new Set()}
        onToggleFavorite={vi.fn()}
        onToggleExpansion={vi.fn()}
      />,
    )
    const expandedMarkup = renderToStaticMarkup(
      <DepartureGroups
        groups={[group('success', now, retainedDepartures)]}
        state="ready"
        referenceNowMs={now}
        departureHorizonMinutes={30}
        expandedStationIds={new Set([station.id])}
        favoriteIds={new Set()}
        onToggleFavorite={vi.fn()}
        onToggleExpansion={vi.fn()}
      />,
    )

    expect(collapsedMarkup).toContain('+30 min anzeigen')
    expect(collapsedMarkup).toContain('aria-expanded="false"')
    expect(collapsedMarkup).toContain('Testhaltestelle 30 Minuten mehr anzeigen')
    expect(expandedMarkup).toContain('Weniger anzeigen')
    expect(expandedMarkup).toContain('aria-expanded="true"')
  })
})
