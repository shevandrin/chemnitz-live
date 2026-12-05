import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createCvagClient,
  CvagApiError,
  validateDeparturesResponse,
  validateStationsResponse,
} from './cvagClient'

const baseUrl = 'https://api.example.test'
const bounds = {
  minLat: 50.83,
  maxLat: 50.835,
  minLon: 12.915,
  maxLon: 12.925,
}

function response(payload: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'content-type': 'application/json' },
    ...init,
  })
}

function fetchReturning(result: Response | Error): typeof fetch {
  return vi.fn(async () => {
    if (result instanceof Error) {
      throw result
    }

    return result
  }) as typeof fetch
}

afterEach(() => {
  vi.useRealTimers()
})

describe('CVAG client', () => {
  it('fetches and transforms stations', async () => {
    const fetchImpl = fetchReturning(
      response({
        stations: [
          { mandator: 'CAG', number: 18, displayName: 'Tschaikowskistr.' },
        ],
      }),
    )
    const client = createCvagClient({ baseUrl, fetchImpl })

    await expect(client.findStations(bounds)).resolves.toEqual([
      { id: 'CAG-18', displayName: 'Tschaikowskistr.' },
    ])
    expect(fetchImpl).toHaveBeenCalledWith(
      new URL(
        `${baseUrl}/eza/mis/stations?minLat=50.83&maxLat=50.835&minLon=12.915&maxLon=12.925`,
      ),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
  })

  it('accepts empty station and departure arrays', async () => {
    const stationsClient = createCvagClient({
      baseUrl,
      fetchImpl: fetchReturning(response({ stations: [] })),
    })
    const departuresClient = createCvagClient({
      baseUrl,
      fetchImpl: fetchReturning(response({ stops: [], now: 1_796_418_242_131 })),
    })

    await expect(stationsClient.findStations(bounds)).resolves.toEqual([])
    await expect(departuresClient.getDepartures('CAG-18')).resolves.toEqual({
      now: 1_796_418_242_131,
      departures: [],
    })
  })

  it('transforms real-time, scheduled-candidate, and unknown timings', async () => {
    const client = createCvagClient({
      baseUrl,
      fetchImpl: fetchReturning(
        response({
          now: 1_796_418_242_131,
          stops: [
            {
              destination: 'Gablenz',
              serviceType: 'TRAM',
              hasActualDeparture: true,
              actualDeparture: 1_796_418_300_000,
              line: '5',
              platform: null,
            },
            {
              destination: 'Aue',
              serviceType: 'CHEMNITZBAHN',
              hasActualDeparture: true,
              actualDeparture: 1_796_418_420_000,
              line: 'C13',
              platform: null,
            },
            {
              destination: 'Hutholz',
              serviceType: 'BUS',
              hasActualDeparture: false,
              actualDeparture: 1_796_418_360_000,
              line: '52',
              platform: 'A',
            },
            {
              destination: 'Zentrum',
              serviceType: 'UNKNOWN_TYPE',
              hasActualDeparture: false,
              line: 'X',
              platform: null,
            },
          ],
        }),
      ),
    })

    await expect(client.getDepartures('CAG-18')).resolves.toMatchObject({
      departures: [
        expect.objectContaining({
          transportMode: 'tram',
          timing: { kind: 'realtime', departureAt: 1_796_418_300_000 },
        }),
        expect.objectContaining({
          line: 'C13',
          transportMode: 'citybahn',
        }),
        expect.objectContaining({
          transportMode: 'bus',
          timing: { kind: 'scheduled', departureAt: 1_796_418_360_000 },
        }),
        expect.objectContaining({
          transportMode: 'unknown',
          timing: { kind: 'unknown', departureAt: null },
        }),
      ],
    })
  })

  it('rejects malformed response structures and fields', () => {
    expect(() => validateStationsResponse({ stations: [{ number: 18 }] })).toThrow(
      CvagApiError,
    )
    expect(() => validateDeparturesResponse({ stops: [], now: 'now' })).toThrow(
      CvagApiError,
    )
    expect(() =>
      validateDeparturesResponse({
        stops: [
          {
            destination: 'Gablenz',
            serviceType: 'TRAM',
            hasActualDeparture: true,
            line: '5',
            platform: null,
          },
        ],
        now: 1,
      }),
    ).toThrow(CvagApiError)
  })

  it('rejects a departure with a missing service type', () => {
    expect(() => validateDeparturesResponse({
      now: 1_796_418_242_131,
      stops: [{
        destination: 'Zentrum',
        hasActualDeparture: true,
        actualDeparture: 1_796_418_300_000,
        line: 'X',
        platform: null,
      }],
    })).toThrow(CvagApiError)
  })

  it.each([429, 500, 503])('surfaces HTTP %s errors', async (status) => {
    const client = createCvagClient({
      baseUrl,
      fetchImpl: fetchReturning(new Response('error', { status })),
    })

    await expect(client.findStations(bounds)).rejects.toMatchObject({
      kind: 'http',
      status,
    })
  })

  it('parses Retry-After for refresh backoff', async () => {
    const client = createCvagClient({
      baseUrl,
      fetchImpl: fetchReturning(
        new Response('rate limited', {
          status: 429,
          headers: { 'retry-after': '30' },
        }),
      ),
    })

    await expect(client.findStations(bounds)).rejects.toMatchObject({
      kind: 'http',
      status: 429,
      retryAfterMs: 30_000,
    })
  })

  it('surfaces network and invalid JSON errors', async () => {
    const networkClient = createCvagClient({
      baseUrl,
      fetchImpl: fetchReturning(new TypeError('network down')),
    })
    const invalidJsonClient = createCvagClient({
      baseUrl,
      fetchImpl: vi.fn(async () =>
        new Response('{not-json', {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      ) as typeof fetch,
    })

    await expect(networkClient.findStations(bounds)).rejects.toMatchObject({
      kind: 'network',
    })
    await expect(invalidJsonClient.findStations(bounds)).rejects.toMatchObject({
      kind: 'invalid-json',
    })
  })

  it('supports caller cancellation', async () => {
    const fetchImpl = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
        }),
    ) as typeof fetch
    const client = createCvagClient({ baseUrl, fetchImpl })
    const controller = new AbortController()
    const request = client.findStations(bounds, controller.signal)

    controller.abort()

    await expect(request).rejects.toMatchObject({ kind: 'cancelled' })
  })

  it('reports request timeouts', async () => {
    vi.useFakeTimers()
    const fetchImpl = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
        }),
    ) as typeof fetch
    const client = createCvagClient({ baseUrl, fetchImpl, timeoutMs: 100 })
    const request = client.findStations(bounds)
    const result = expect(request).rejects.toMatchObject({ kind: 'timeout' })

    await vi.advanceTimersByTimeAsync(100)

    await result
  })

  it('rejects invalid client arguments before making requests', async () => {
    const fetchImpl = fetchReturning(response({ stations: [] }))
    const client = createCvagClient({ baseUrl, fetchImpl })

    await expect(
      client.findStations({ ...bounds, minLat: 91 }),
    ).rejects.toMatchObject({ kind: 'invalid-argument' })
    await expect(client.getDepartures('not-a-station')).rejects.toMatchObject({
      kind: 'invalid-argument',
    })
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})
