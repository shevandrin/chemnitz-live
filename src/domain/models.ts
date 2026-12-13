export type TransportMode =
  | 'bus'
  | 'tram'
  | 'citybahn'
  | 'unknown'

export type MonitorMode = 'nearby' | 'favorites'

export type NearbySearchMode = 'automatic' | 'manual'

export interface AppSettings {
  nearbySearchMode: NearbySearchMode
  nearbyRadiusMeters: number
  departureHorizonMinutes: 15 | 30 | 45 | 60
  platformGroupingEnabled: boolean
}

export interface Station {
  id: string
  displayName: string
}

export interface FavoriteStation {
  id: string
  displayName: string
}

export type DepartureTiming =
  | {
      kind: 'realtime'
      departureAt: number
    }
  | {
      kind: 'scheduled'
      departureAt: number
    }
  | {
      kind: 'unknown'
      departureAt: null
    }

export interface Departure {
  id: string
  stationId: string
  line: string
  transportMode: TransportMode
  destination: string
  platform: string | null
  timing: DepartureTiming
}

export type RefreshStatus = 'idle' | 'loading' | 'success' | 'stale' | 'error'

export interface RefreshState {
  status: RefreshStatus
  lastSuccessfulAt: number | null
  errorMessage: string | null
}
