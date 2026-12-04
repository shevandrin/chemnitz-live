const CVAG_ORIGIN = 'https://www.cvag.de'
const DEFAULT_TIMEOUT_MS = 8_000
const DEFAULT_ALLOWED_ORIGINS = [
  'https://shevandrin.github.io',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]
const ALLOWED_METHODS = 'GET, OPTIONS'
const ALLOWED_HEADERS = 'Content-Type'
const EXPECTED_STATION_QUERY = ['maxLat', 'maxLon', 'minLat', 'minLon']
const MAX_LATITUDE_SPAN = 0.25
const MAX_LONGITUDE_SPAN = 0.5

export interface WorkerEnv {
  ALLOWED_ORIGINS?: string
  DEV_DIAGNOSTICS?: string
  UPSTREAM_TIMEOUT_MS?: string
}

type UpstreamFetch = typeof fetch

interface Route {
  kind: 'stations' | 'departures'
  stationId?: string
}

interface BoundingBox {
  minLat: number
  maxLat: number
  minLon: number
  maxLon: number
}

function parseAllowedOrigins(env: WorkerEnv): Set<string> {
  const configuredOrigins = env.ALLOWED_ORIGINS?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)

  return new Set(
    configuredOrigins && configuredOrigins.length > 0
      ? configuredOrigins
      : DEFAULT_ALLOWED_ORIGINS,
  )
}

function getTimeoutMs(env: WorkerEnv): number {
  const configuredTimeout = Number(env.UPSTREAM_TIMEOUT_MS)

  if (!Number.isFinite(configuredTimeout) || configuredTimeout <= 0) {
    return DEFAULT_TIMEOUT_MS
  }

  return Math.min(configuredTimeout, 15_000)
}

function jsonResponse(
  body: unknown,
  status: number,
  origin: string | null,
  allowedOrigins: Set<string>,
  extraHeaders: HeadersInit = {},
): Response {
  const headers = new Headers(extraHeaders)
  headers.set('Content-Type', 'application/json; charset=utf-8')
  headers.set('Cache-Control', 'no-store')
  addCorsHeaders(headers, origin, allowedOrigins)

  return new Response(JSON.stringify(body), { status, headers })
}

function addCorsHeaders(
  headers: Headers,
  origin: string | null,
  allowedOrigins: Set<string>,
): void {
  headers.append('Vary', 'Origin')

  if (origin !== null && allowedOrigins.has(origin)) {
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Access-Control-Allow-Methods', ALLOWED_METHODS)
    headers.set('Access-Control-Allow-Headers', ALLOWED_HEADERS)
    headers.set('Access-Control-Max-Age', '600')
    headers.set('Access-Control-Expose-Headers', 'Retry-After')
  }
}

function methodNotAllowed(
  origin: string | null,
  allowedOrigins: Set<string>,
): Response {
  return jsonResponse(
    { error: 'method_not_allowed' },
    405,
    origin,
    allowedOrigins,
    { Allow: ALLOWED_METHODS },
  )
}

function routeFor(pathname: string): Route | null {
  if (pathname === '/eza/mis/stations') {
    return { kind: 'stations' }
  }

  const departureMatch = pathname.match(/^\/eza\/mis\/stops\/station\/([^/]+)$/)

  if (departureMatch) {
    let stationId = departureMatch[1]

    try {
      stationId = decodeURIComponent(stationId)
    } catch {
      return { kind: 'departures', stationId }
    }

    return { kind: 'departures', stationId }
  }

  return null
}

function hasOnlyExpectedQueryParameters(
  searchParams: URLSearchParams,
  expected: readonly string[],
): boolean {
  const received = [...new Set([...searchParams.keys()])].sort()
  const allowed = [...expected].sort()

  return (
    received.length === allowed.length &&
    received.every((parameter, index) => parameter === allowed[index]) &&
    expected.every((parameter) => searchParams.getAll(parameter).length === 1)
  )
}

function parseCoordinate(
  searchParams: URLSearchParams,
  name: string,
): number | null {
  const value = searchParams.get(name)

  if (value === null || value.trim() === '' || value.length > 32) {
    return null
  }

  const coordinate = Number(value)
  return Number.isFinite(coordinate) ? coordinate : null
}

function validateBoundingBox(searchParams: URLSearchParams): BoundingBox | null {
  if (!hasOnlyExpectedQueryParameters(searchParams, EXPECTED_STATION_QUERY)) {
    return null
  }

  const minLat = parseCoordinate(searchParams, 'minLat')
  const maxLat = parseCoordinate(searchParams, 'maxLat')
  const minLon = parseCoordinate(searchParams, 'minLon')
  const maxLon = parseCoordinate(searchParams, 'maxLon')

  if (minLat === null || maxLat === null || minLon === null || maxLon === null) {
    return null
  }

  if (
    minLat < -90 ||
    maxLat > 90 ||
    minLon < -180 ||
    maxLon > 180 ||
    minLat >= maxLat ||
    minLon >= maxLon ||
    maxLat - minLat > MAX_LATITUDE_SPAN ||
    maxLon - minLon > MAX_LONGITUDE_SPAN
  ) {
    return null
  }

  return { minLat, maxLat, minLon, maxLon }
}

function validateRouteQuery(
  route: Route,
  searchParams: URLSearchParams,
): boolean {
  if (route.kind === 'departures') {
    return [...searchParams].length === 0
  }

  return validateBoundingBox(searchParams) !== null
}

function isValidStationId(stationId: string | undefined): stationId is string {
  return stationId !== undefined && /^[A-Za-z0-9]+-\d+$/.test(stationId)
}

function createUpstreamUrl(requestUrl: URL, route: Route): URL {
  const upstreamUrl = new URL(CVAG_ORIGIN)
  upstreamUrl.pathname = requestUrl.pathname

  if (route.kind === 'stations') {
    upstreamUrl.search = requestUrl.search
  }

  return upstreamUrl
}

function logDevelopmentFetchError(env: WorkerEnv, error: unknown): void {
  if (env.DEV_DIAGNOSTICS !== 'true') {
    return
  }

  const details = error instanceof Error
    ? {
        name: error.name,
        message: error.message,
        cause:
          error.cause instanceof Error
            ? { name: error.cause.name, message: error.cause.message }
            : error.cause === undefined
              ? undefined
              : String(error.cause),
      }
    : { name: 'UnknownError', message: String(error) }

  console.error('[worker] Upstream fetch failed.', details)
}

function copyUpstreamResponse(
  response: Response,
  origin: string | null,
  allowedOrigins: Set<string>,
): Response {
  const headers = new Headers()
  const contentType = response.headers.get('content-type')
  const retryAfter = response.headers.get('retry-after')

  if (contentType !== null) {
    headers.set('Content-Type', contentType)
  }

  if (retryAfter !== null) {
    headers.set('Retry-After', retryAfter)
  }

  headers.set('Cache-Control', 'no-store')
  addCorsHeaders(headers, origin, allowedOrigins)

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

async function fetchUpstream(
  url: URL,
  timeoutMs: number,
  upstreamFetch: UpstreamFetch,
): Promise<Response> {
  const controller = new AbortController()
  let timedOut = false
  const timeoutId = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

  try {
    try {
      const response = await upstreamFetch(url, {
        method: 'GET',
        // Workerd supports "manual" without an additional compatibility flag.
        // Redirect responses are rejected below and are never followed.
        redirect: 'manual',
        headers: {
          Accept: 'application/json',
          'Cache-Control': 'no-store',
        },
        signal: controller.signal,
      })

      if (response.status >= 300 && response.status < 400) {
        throw new Error('Upstream redirects are not accepted.')
      }

      return response
    } catch (error) {
      if (timedOut) {
        throw new Error('Upstream request timed out.', { cause: error })
      }

      throw error
    }
  } finally {
    clearTimeout(timeoutId)
  }
}

export async function handleRequest(
  request: Request,
  env: WorkerEnv,
  upstreamFetch: UpstreamFetch = fetch,
): Promise<Response> {
  const allowedOrigins = parseAllowedOrigins(env)
  const origin = request.headers.get('Origin')
  const requestUrl = new URL(request.url)
  const route = routeFor(requestUrl.pathname)

  if (route === null) {
    return jsonResponse(
      { error: 'not_found' },
      404,
      origin,
      allowedOrigins,
    )
  }

  if (route.kind === 'departures' && !isValidStationId(route.stationId)) {
    return jsonResponse(
      { error: 'invalid_request' },
      400,
      origin,
      allowedOrigins,
    )
  }

  if (request.method !== 'GET' && request.method !== 'OPTIONS') {
    return methodNotAllowed(origin, allowedOrigins)
  }

  if (!validateRouteQuery(route, requestUrl.searchParams)) {
    return jsonResponse(
      { error: 'invalid_request' },
      400,
      origin,
      allowedOrigins,
    )
  }

  if (request.method === 'OPTIONS') {
    if (origin === null || !allowedOrigins.has(origin)) {
      return jsonResponse(
        { error: 'origin_not_allowed' },
        403,
        origin,
        allowedOrigins,
      )
    }

    return new Response(null, {
      status: 204,
      headers: {
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Headers': ALLOWED_HEADERS,
        'Access-Control-Allow-Methods': ALLOWED_METHODS,
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Max-Age': '600',
        Vary: 'Origin',
      },
    })
  }

  try {
    const upstreamResponse = await fetchUpstream(
      createUpstreamUrl(requestUrl, route),
      getTimeoutMs(env),
      upstreamFetch,
    )

    return copyUpstreamResponse(upstreamResponse, origin, allowedOrigins)
  } catch (error) {
    logDevelopmentFetchError(env, error)
    const message = error instanceof Error ? error.message : 'Upstream error.'
    const isTimeout = message === 'Upstream request timed out.'

    return jsonResponse(
      { error: isTimeout ? 'upstream_timeout' : 'upstream_unavailable' },
      isTimeout ? 504 : 502,
      origin,
      allowedOrigins,
    )
  }
}

const worker = {
  fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleRequest(request, env)
  },
}

export default worker
