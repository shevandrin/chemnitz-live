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
        platformGroupingEnabled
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

  it('keeps the existing flat display when visible departures have no platforms', () => {
    const now = Date.UTC(2026, 0, 15, 11, 0)
    const markup = renderToStaticMarkup(
      <DepartureGroups
        groups={[group('success', now, [
          {
            id: 'flat',
            stationId: station.id,
            line: '5',
            transportMode: 'tram',
            destination: 'Gablenz',
            platform: null,
            timing: { kind: 'realtime', departureAt: now + 5 * 60_000 },
          },
          {
            id: 'whitespace-platform',
            stationId: station.id,
            line: '9',
            transportMode: 'tram',
            destination: 'Bernsdorf',
            platform: '  ',
            timing: { kind: 'realtime', departureAt: now + 6 * 60_000 },
          },
        ])]}
        state="ready"
        referenceNowMs={now}
        departureHorizonMinutes={30}
        platformGroupingEnabled={false}
        expandedStationIds={new Set()}
        favoriteIds={new Set()}
        onToggleFavorite={vi.fn()}
        onToggleExpansion={vi.fn()}
      />,
    )

    expect(markup).not.toContain('Steig ')
    expect(markup).not.toContain('Bahnsteig')
    expect(markup).toContain('Gablenz')
  })

  it('renders platform groups after visible filtering and removes row platform labels', () => {
    const now = Date.UTC(2026, 0, 15, 11, 0)
    const markup = renderToStaticMarkup(
      <DepartureGroups
        groups={[group('success', now, [
          {
            id: 'platform-11',
            stationId: station.id,
            line: '5',
            transportMode: 'tram',
            destination: 'Zentralhaltestelle',
            platform: '11',
            timing: { kind: 'realtime', departureAt: now + 4 * 60_000 },
          },
          {
            id: 'platform-1',
            stationId: station.id,
            line: 'C13',
            transportMode: 'citybahn',
            destination: 'Hauptbahnhof',
            platform: '1',
            timing: { kind: 'scheduled', departureAt: now + 3 * 60_000 },
          },
          {
            id: 'unknown',
            stationId: station.id,
            line: 'N14',
            transportMode: 'unknown',
            destination: 'Bernsdorf',
            platform: null,
            timing: { kind: 'realtime', departureAt: now + 2 * 60_000 },
          },
          {
            id: 'outside-horizon',
            stationId: station.id,
            line: '9',
            transportMode: 'tram',
            destination: 'Excluded',
            platform: '2',
            timing: { kind: 'realtime', departureAt: now + 61 * 60_000 },
          },
        ])]}
        state="ready"
        referenceNowMs={now}
        departureHorizonMinutes={30}
        platformGroupingEnabled
        expandedStationIds={new Set()}
        favoriteIds={new Set()}
        onToggleFavorite={vi.fn()}
        onToggleExpansion={vi.fn()}
      />,
    )

    expect(markup.indexOf('Steig 1')).toBeLessThan(markup.indexOf('Steig 11'))
    expect(markup.indexOf('Steig 11')).toBeLessThan(markup.indexOf('Ohne Steigangabe'))
    expect(markup).not.toContain('Steig 2')
    expect(markup).not.toContain('Bahnsteig 11')
    expect(markup).not.toContain('Excluded')
    expect(markup).toContain('C13')
    expect(markup).toContain('Planzeit – nicht bestätigt')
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
        platformGroupingEnabled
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
        platformGroupingEnabled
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
