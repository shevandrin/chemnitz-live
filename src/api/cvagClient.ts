import type { Departure, Station, TransportMode } from '../domain/models'
import type {
  CvagDeparturesResponse,
  CvagStationRecord,
  CvagStationsResponse,
  CvagStopRecord,
} from './cvagTypes'

export const DEFAULT_CVAG_API_BASE_URL = 'https://www.cvag.de'
export const DEFAULT_REQUEST_TIMEOUT_MS = 10_000

type CvagApiErrorKind =
  | 'invalid-argument'
  | 'network'
  | 'http'
  | 'timeout'
  | 'cancelled'
  | 'invalid-json'
  | 'invalid-response'

export class CvagApiError extends Error {
  readonly kind: CvagApiErrorKind
  readonly status: number | undefined
  readonly retryAfterMs: number | undefined

  constructor(
    kind: CvagApiErrorKind,
    message: string,
    status?: number,
    retryAfterMs?: number,
  ) {
    super(message)
    this.name = 'CvagApiError'
    this.kind = kind
    this.status = status
    this.retryAfterMs = retryAfterMs
  }
}

export interface StationSearchBounds {
  minLat: number
  maxLat: number
  minLon: number
  maxLon: number
}

export interface CvagClientOptions {
  baseUrl?: string
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

export interface CvagClient {
  findStations(
    bounds: StationSearchBounds,
    signal?: AbortSignal,
  ): Promise<Station[]>
  getDepartures(
    stationId: string,
    signal?: AbortSignal,
  ): Promise<{ now: number; departures: Departure[] }>
}

function getConfiguredBaseUrl(): string {
  return import.meta.env.VITE_API_BASE_URL?.trim() || DEFAULT_CVAG_API_BASE_URL
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function invalidResponse(message: string): CvagApiError {
  return new CvagApiError('invalid-response', message)
}

function validateBounds(bounds: StationSearchBounds): void {
  const values = [bounds.minLat, bounds.maxLat, bounds.minLon, bounds.maxLon]

  if (!values.every(Number.isFinite)) {
    throw new CvagApiError(
      'invalid-argument',
      'Die Stationssuche benötigt gültige Koordinaten.',
    )
  }

  if (
    bounds.minLat < -90 ||
    bounds.maxLat > 90 ||
    bounds.minLon < -180 ||
    bounds.maxLon > 180 ||
    bounds.minLat >= bounds.maxLat ||
    bounds.minLon >= bounds.maxLon
  ) {
    throw new CvagApiError(
      'invalid-argument',
      'Der Suchbereich für Haltestellen ist ungültig.',
    )
  }
}

function validateStationId(stationId: string): void {
  if (!/^[A-Za-z0-9]+-\d+$/.test(stationId)) {
    throw new CvagApiError(
      'invalid-argument',
      'Die Haltestellen-ID ist ungültig.',
    )
  }
}

function validateStationRecord(
  value: unknown,
  index: number,
): CvagStationRecord {
  if (!isRecord(value)) {
    throw invalidResponse(`Haltestelle an Position ${index} ist ungültig.`)
  }

  if (
    typeof value.mandator !== 'string' ||
    value.mandator.length === 0 ||
    !isFiniteNumber(value.number) ||
    !Number.isInteger(value.number) ||
    value.number < 0 ||
    typeof value.displayName !== 'string' ||
    value.displayName.length === 0
  ) {
    throw invalidResponse(`Haltestelle an Position ${index} enthält ungültige Felder.`)
  }

  return {
    mandator: value.mandator,
    number: value.number,
    displayName: value.displayName,
  }
}

export function validateStationsResponse(value: unknown): CvagStationsResponse {
  if (!isRecord(value) || !Array.isArray(value.stations)) {
    throw invalidResponse('Die CVAG-Antwort für Haltestellen ist ungültig.')
  }

  return {
    stations: value.stations.map(validateStationRecord),
  }
}

function validateStopRecord(value: unknown, index: number): CvagStopRecord {
  if (!isRecord(value)) {
    throw invalidResponse(`Abfahrt an Position ${index} ist ungültig.`)
  }

  const actualDeparture = value.actualDeparture

  if (
    typeof value.destination !== 'string' ||
    typeof value.serviceType !== 'string' ||
    typeof value.hasActualDeparture !== 'boolean' ||
    typeof value.line !== 'string' ||
    (value.platform !== null && typeof value.platform !== 'string') ||
    (actualDeparture !== undefined &&
      actualDeparture !== null &&
      !isFiniteNumber(actualDeparture)) ||
    (value.hasActualDeparture && !isFiniteNumber(actualDeparture))
  ) {
    throw invalidResponse(`Abfahrt an Position ${index} enthält ungültige Felder.`)
  }

  return {
    destination: value.destination,
    serviceType: value.serviceType,
    hasActualDeparture: value.hasActualDeparture,
    actualDeparture: actualDeparture as number | null | undefined,
    line: value.line,
    platform: value.platform,
  }
}

export function validateDeparturesResponse(
  value: unknown,
): CvagDeparturesResponse {
  if (
    !isRecord(value) ||
    !Array.isArray(value.stops) ||
    !isFiniteNumber(value.now)
  ) {
    throw invalidResponse('Die CVAG-Antwort für Abfahrten ist ungültig.')
  }

  return {
    stops: value.stops.map(validateStopRecord),
    now: value.now,
  }
}

function mapTransportMode(serviceType: string): TransportMode {
  switch (serviceType.trim().toUpperCase()) {
    case 'BUS':
      return 'bus'
    case 'TRAM':
    case 'STRASSENBAHN':
      return 'tram'
    case 'TRAIN':
    case 'RAIL':
      return 'train'
    case 'FERRY':
      return 'ferry'
    default:
      return 'unknown'
  }
}

function toStation(record: CvagStationRecord): Station {
  return {
    id: `${record.mandator}-${record.number}`,
    displayName: record.displayName,
  }
}

function toDeparture(
  stationId: string,
  record: CvagStopRecord,
  index: number,
): Departure {
  const departureAt = record.actualDeparture ?? null

  return {
    id: `${stationId}:${index}`,
    stationId,
    line: record.line,
    transportMode: mapTransportMode(record.serviceType),
    destination: record.destination,
    platform: record.platform,
    timing:
      isFiniteNumber(departureAt)
        ? {
            // CVAG supplies the timestamp in actualDeparture even when the
            // actual-departure flag is false. Its scheduled meaning remains
            // an API investigation result, not a fabricated client field.
            kind: record.hasActualDeparture ? 'realtime' : 'scheduled',
            departureAt,
          }
        : { kind: 'unknown', departureAt: null },
  }
}

function createRequestUrl(baseUrl: string, path: string): URL {
  return new URL(`${normalizeBaseUrl(baseUrl)}${path}`)
}

function parseRetryAfter(value: string | null, nowMs = Date.now()): number | undefined {
  if (value === null) {
    return undefined
  }

  const seconds = Number(value)
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1_000
  }

  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) && timestamp >= nowMs
    ? timestamp - nowMs
    : undefined
}

async function requestJson<T>(
  url: URL,
  validate: (value: unknown) => T,
  fetchImpl: typeof fetch,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<T> {
  if (signal?.aborted) {
    throw new CvagApiError('cancelled', 'Die Anfrage wurde abgebrochen.')
  }

  const controller = new AbortController()
  let timedOut = false
  const abortFromCaller = () => controller.abort()
  const timeoutId = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

  signal?.addEventListener('abort', abortFromCaller, { once: true })

  try {
    let response: Response

    try {
      response = await fetchImpl(url, { signal: controller.signal })
    } catch {
      if (timedOut) {
        throw new CvagApiError('timeout', 'Die CVAG-Anfrage ist abgelaufen.')
      }

      if (signal?.aborted) {
        throw new CvagApiError('cancelled', 'Die Anfrage wurde abgebrochen.')
      }

      throw new CvagApiError('network', 'CVAG ist derzeit nicht erreichbar.')
    }

    if (!response.ok) {
      throw new CvagApiError(
        'http',
        `CVAG antwortete mit HTTP ${response.status}.`,
        response.status,
        parseRetryAfter(response.headers.get('retry-after')),
      )
    }

    const contentType = response.headers.get('content-type') ?? ''

    if (!contentType.toLowerCase().includes('json')) {
      throw new CvagApiError(
        'invalid-json',
        'CVAG hat keine JSON-Antwort geliefert.',
      )
    }

    let payload: unknown

    try {
      payload = await response.json()
    } catch {
      throw new CvagApiError('invalid-json', 'Die CVAG-Antwort ist kein gültiges JSON.')
    }

    return validate(payload)
  } finally {
    clearTimeout(timeoutId)
    signal?.removeEventListener('abort', abortFromCaller)
  }
}

export function createCvagClient(options: CvagClientOptions = {}): CvagClient {
  const baseUrl = options.baseUrl ?? getConfiguredBaseUrl()
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS

  return {
    async findStations(bounds, signal) {
      validateBounds(bounds)

      const params = new URLSearchParams({
        minLat: String(bounds.minLat),
        maxLat: String(bounds.maxLat),
        minLon: String(bounds.minLon),
        maxLon: String(bounds.maxLon),
      })
      const url = createRequestUrl(baseUrl, `/eza/mis/stations?${params}`)

      const response = await requestJson(
        url,
        validateStationsResponse,
        fetchImpl,
        timeoutMs,
        signal,
      )

      return response.stations.map(toStation)
    },

    async getDepartures(stationId, signal) {
      validateStationId(stationId)
      const url = createRequestUrl(
        baseUrl,
        `/eza/mis/stops/station/${encodeURIComponent(stationId)}`,
      )

      const response = await requestJson(
        url,
        validateDeparturesResponse,
        fetchImpl,
        timeoutMs,
        signal,
      )

      return {
        now: response.now,
        departures: response.stops.map((stop, index) =>
          toDeparture(stationId, stop, index),
        ),
      }
    },
  }
}
