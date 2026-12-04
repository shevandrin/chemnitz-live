import { afterEach, describe, expect, it, vi } from 'vitest'
import { handleRequest } from './index'

const productionOrigin = 'https://shevandrin.github.io'
const localOrigin = 'http://localhost:5173'
const env = {
  ALLOWED_ORIGINS: `${productionOrigin},${localOrigin}`,
  UPSTREAM_TIMEOUT_MS: '100',
}

function request(path: string, init?: RequestInit): Request {
  return new Request(`https://worker.example.test${path}`, init)
}

function upstreamResponse(body: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
    ...init,
  })
}

afterEach(() => {
  vi.useRealTimers()
})

describe('Cloudflare Worker proxy', () => {
  it('proxies valid station searches to the fixed CVAG host', async () => {
    const upstreamFetch = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe(
        'https://www.cvag.de/eza/mis/stations?minLat=50.7&maxLat=50.9&minLon=12.7&maxLon=13.15',
      )
      return upstreamResponse({ stations: [] })
    })

    const response = await handleRequest(
      request(
        '/eza/mis/stations?minLat=50.7&maxLat=50.9&minLon=12.7&maxLon=13.15',
        { headers: { Origin: productionOrigin } },
      ),
      env,
      upstreamFetch,
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('access-control-allow-origin')).toBe(
      productionOrigin,
    )
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(upstreamFetch).toHaveBeenCalledOnce()
  })

  it('proxies valid departure requests without query parameters', async () => {
    const upstreamFetch = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe(
        'https://www.cvag.de/eza/mis/stops/station/CAG-18',
      )
      return upstreamResponse({ stops: [], now: 1_796_418_242_131 })
    })

    const response = await handleRequest(
      request('/eza/mis/stops/station/CAG-18', {
        headers: { Origin: localOrigin },
      }),
      env,
      upstreamFetch,
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('access-control-allow-origin')).toBe(localOrigin)
  })

  it('rejects invalid bounding boxes and station identifiers', async () => {
    const upstreamFetch = vi.fn()

    const tooLarge = await handleRequest(
      request('/eza/mis/stations?minLat=50&maxLat=51&minLon=12&maxLon=13'),
      env,
      upstreamFetch,
    )
    const unexpectedParameter = await handleRequest(
      request(
        '/eza/mis/stations?minLat=50.7&maxLat=50.9&minLon=12.7&maxLon=13.15&url=https://evil.test',
      ),
      env,
      upstreamFetch,
    )
    const invalidStation = await handleRequest(
      request('/eza/mis/stops/station/https%3A%2F%2Fevil.test'),
      env,
      upstreamFetch,
    )

    expect(tooLarge.status).toBe(400)
    expect(unexpectedParameter.status).toBe(400)
    expect(invalidStation.status).toBe(400)
    expect(upstreamFetch).not.toHaveBeenCalled()
  })

  it('rejects unsupported paths and methods', async () => {
    const upstreamFetch = vi.fn()
    const unsupportedPath = await handleRequest(
      request('/proxy?url=https://evil.test'),
      env,
      upstreamFetch,
    )
    const unsupportedMethod = await handleRequest(
      request('/eza/mis/stops/station/CAG-18', { method: 'POST' }),
      env,
      upstreamFetch,
    )

    expect(unsupportedPath.status).toBe(404)
    expect(unsupportedMethod.status).toBe(405)
    expect(unsupportedMethod.headers.get('allow')).toBe('GET, OPTIONS')
    expect(upstreamFetch).not.toHaveBeenCalled()
  })

  it('handles allowed and disallowed CORS preflight requests', async () => {
    const allowed = await handleRequest(
      request('/eza/mis/stops/station/CAG-18', {
        method: 'OPTIONS',
        headers: {
          Origin: productionOrigin,
          'Access-Control-Request-Method': 'GET',
        },
      }),
      env,
    )
    const disallowed = await handleRequest(
      request('/eza/mis/stops/station/CAG-18', {
        method: 'OPTIONS',
        headers: { Origin: 'https://other.example' },
      }),
      env,
    )

    expect(allowed.status).toBe(204)
    expect(allowed.headers.get('access-control-allow-origin')).toBe(
      productionOrigin,
    )
    expect(disallowed.status).toBe(403)
    expect(disallowed.headers.get('access-control-allow-origin')).toBeNull()
  })

  it('preserves upstream status and Retry-After headers', async () => {
    const upstreamFetch = vi.fn(async () =>
      upstreamResponse(
        { error: 'rate limited' },
        { status: 429, headers: { 'retry-after': '30' } },
      ),
    )

    const response = await handleRequest(
      request('/eza/mis/stops/station/CAG-18', {
        headers: { Origin: productionOrigin },
      }),
      env,
      upstreamFetch,
    )

    expect(response.status).toBe(429)
    expect(response.headers.get('retry-after')).toBe('30')
    expect(response.headers.get('access-control-expose-headers')).toBe('Retry-After')
  })

  it('rejects upstream redirects without following them', async () => {
    const upstreamFetch = vi.fn(async () =>
      upstreamResponse(null, {
        status: 302,
        headers: { location: 'https://other.example' },
      }),
    )

    const response = await handleRequest(
      request('/eza/mis/stops/station/CAG-18'),
      env,
      upstreamFetch,
    )

    expect(response.status).toBe(502)
    expect(await response.json()).toEqual({ error: 'upstream_unavailable' })
  })

  it('returns a gateway error when the upstream request times out', async () => {
    vi.useFakeTimers()
    const upstreamFetch = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          )
        }),
    )
    const responsePromise = handleRequest(
      request('/eza/mis/stops/station/CAG-18'),
      env,
      upstreamFetch,
    )
    const responseExpectation = expect(responsePromise).resolves.toMatchObject({
      status: 504,
    })

    await vi.advanceTimersByTimeAsync(100)
    await responseExpectation
  })
})
