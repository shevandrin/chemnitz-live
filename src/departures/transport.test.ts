import { describe, expect, it } from 'vitest'
import type { TransportMode } from '../domain/models'
import { getTransportIndicator } from './transport'

describe('transport indicators', () => {
  it.each([
    ['bus', 'B', 'Bus'],
    ['tram', 'T', 'Straßenbahn'],
    ['citybahn', 'C', 'City-Bahn'],
    ['unknown', 'V', 'Unbekanntes Verkehrsmittel'],
  ] as const)('maps %s to %s', (mode, letter, label) => {
    expect(getTransportIndicator(mode as TransportMode)).toEqual({ letter, label })
  })
})
