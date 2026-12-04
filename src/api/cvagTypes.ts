export interface CvagStationRecord {
  mandator: string
  number: number
  displayName: string
}

export interface CvagStationsResponse {
  stations: CvagStationRecord[]
}

export interface CvagStopRecord {
  destination: string
  serviceType: string
  hasActualDeparture: boolean
  actualDeparture?: number | null
  line: string
  platform: string | null
}

export interface CvagDeparturesResponse {
  stops: CvagStopRecord[]
  now: number
}
