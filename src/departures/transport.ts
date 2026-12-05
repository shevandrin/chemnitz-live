import type { TransportMode } from '../domain/models'

export interface TransportIndicator {
  letter: 'B' | 'T' | 'C' | 'V'
  label: string
}

export function getTransportIndicator(mode: TransportMode): TransportIndicator {
  switch (mode) {
    case 'bus':
      return { letter: 'B', label: 'Bus' }
    case 'tram':
      return { letter: 'T', label: 'Straßenbahn' }
    case 'citybahn':
      return { letter: 'C', label: 'City-Bahn' }
    default:
      return { letter: 'V', label: 'Unbekanntes Verkehrsmittel' }
  }
}
