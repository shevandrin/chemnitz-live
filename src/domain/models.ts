export type TransportMode =
  | 'bus'
  | 'tram'
  | 'train'
  | 'ferry'
  | 'unknown'

export type MonitorMode = 'nearby' | 'favorites'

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
