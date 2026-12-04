import { describe, expect, it } from 'vitest'
import type { Departure } from './models'
import {
  calculateServerClockOffset,
  filterDeparturesWithinNext30Minutes,
  formatDepartureTime,
  formatRemainingTime,
  getRemainingMinutes,
  isStaleData,
  removePastDepartures,
  sortDeparturesChronologically,
} from './time'

const nowMs = Date.UTC(2026, 0, 15, 11, 0)
const minuteMs = 60_000

function departure(
  id: string,
  departureAt: number | null,
  kind: 'realtime' | 'scheduled' | 'unknown' = 'realtime',
): Departure {
  return {
    id,
    stationId: 'CAG-18',
    line: '5',
    transportMode: 'tram',
    destination: 'Gablenz',
    platform: null,
    timing: { kind, departureAt } as Departure['timing'],
  }
}

describe('time utilities', () => {
  it('calculates the server-to-client clock offset', () => {
    expect(calculateServerClockOffset(10_002, 10_000)).toBe(2)
  })

  it('returns non-negative remaining minutes and handles unknown times', () => {
    expect(getRemainingMinutes(nowMs + 20_000, nowMs)).toBe(1)
    expect(getRemainingMinutes(nowMs - minuteMs, nowMs)).toBe(0)
    expect(getRemainingMinutes(null, nowMs)).toBeNull()
    expect(getRemainingMinutes(Number.NaN, nowMs)).toBeNull()
  })

  it('formats absolute departure times in Europe/Berlin', () => {
    const departureAt = Date.UTC(2026, 0, 15, 11, 5)

    expect(formatDepartureTime(departureAt)).toBe('12:05')
    expect(formatDepartureTime(null)).toBeNull()
    expect(formatDepartureTime(Number.NaN)).toBeNull()
  })

  it('uses Jetzt for departures less than one minute away', () => {
    expect(formatRemainingTime(nowMs + 20_000, nowMs)).toBe('Jetzt')
    expect(formatRemainingTime(nowMs + 2 * minuteMs, nowMs)).toBe('2 Min.')
    expect(formatRemainingTime(null, nowMs)).toBeNull()
  })

  it('removes past and unknown departures', () => {
    const departures = [
      departure('past', nowMs - minuteMs),
      departure('now', nowMs),
      departure('unknown', null, 'unknown'),
    ]

    expect(removePastDepartures(departures, nowMs).map(({ id }) => id)).toEqual([
      'now',
    ])
  })

  it('keeps only departures within the next 30 minutes', () => {
    const departures = [
      departure('now', nowMs),
      departure('window-end', nowMs + 30 * minuteMs),
      departure('too-late', nowMs + 31 * minuteMs),
      departure('unknown', null, 'unknown'),
    ]

    expect(
      filterDeparturesWithinNext30Minutes(departures, nowMs).map(({ id }) => id),
    ).toEqual(['now', 'window-end'])
  })

  it('sorts timestamped departures chronologically without mutating input', () => {
    const departures = [
      departure('late', nowMs + 10 * minuteMs),
      departure('unknown', null, 'unknown'),
      departure('early', nowMs + minuteMs),
    ]

    expect(sortDeparturesChronologically(departures).map(({ id }) => id)).toEqual([
      'early',
      'late',
      'unknown',
    ])
    expect(departures.map(({ id }) => id)).toEqual(['late', 'unknown', 'early'])
  })

  it('identifies missing and old successful data as stale', () => {
    expect(isStaleData(null, nowMs, 90_000)).toBe(true)
    expect(isStaleData(nowMs - 90_000, nowMs, 90_000)).toBe(true)
    expect(isStaleData(nowMs - 89_999, nowMs, 90_000)).toBe(false)
  })
})
