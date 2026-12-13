import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'

const DEFAULT_ATTEMPTS = 6
const DEFAULT_TIMEOUT_MS = 10_000
const DEFAULT_DELAY_MS = 10_000

const MIME_TYPES = new Map([
  ['.css', ['text/css']],
  ['.html', ['text/html']],
  ['.ico', ['image/x-icon', 'image/vnd.microsoft.icon']],
  ['.js', ['application/javascript', 'text/javascript']],
  ['.json', ['application/json']],
  ['.png', ['image/png']],
  ['.svg', ['image/svg+xml']],
  ['.webmanifest', ['application/manifest+json', 'application/json']],
  ['.woff2', ['font/woff2', 'application/font-woff2']],
])

function parseArguments(argv) {
  const options = {
    artifactDirectory: 'dist',
    url: undefined,
    expectedBuildId: undefined,
    attempts: DEFAULT_ATTEMPTS,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    delayMs: DEFAULT_DELAY_MS,
  }

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]
    const next = argv[index + 1]

    if (argument === '--directory') {
      options.artifactDirectory = next
      index += 1
    } else if (argument === '--url') {
      options.url = next
      index += 1
    } else if (argument === '--expected-build-id') {
      options.expectedBuildId = normalizeBuildId(next)
      index += 1
    } else if (argument === '--attempts') {
      options.attempts = parsePositiveInteger(next, '--attempts')
      index += 1
    } else if (argument === '--timeout-ms') {
      options.timeoutMs = parsePositiveInteger(next, '--timeout-ms')
      index += 1
    } else if (argument === '--delay-ms') {
      options.delayMs = parseNonNegativeInteger(next, '--delay-ms')
      index += 1
    } else {
      throw new Error(`Unknown argument: ${argument}`)
    }
  }

  if (options.url !== undefined && options.expectedBuildId === undefined) {
    throw new Error('--expected-build-id is required for deployed validation')
  }

  return options
}

function parsePositiveInteger(value, name) {
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer`)
  }
  return parsed
}

function parseNonNegativeInteger(value, name) {
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`${name} must be a non-negative integer`)
  }
  return parsed
}

function normalizeBuildId(value) {
  const trimmed = value?.trim()
  return trimmed === undefined || trimmed.length === 0 ? undefined : trimmed.slice(0, 7)
}

function normalizeBasePath(value) {
  if (typeof value !== 'string') {
    throw new TypeError(`Base path must be a string, received ${typeof value}`)
  }

  const pathname = value.startsWith('/')
    ? new URL(value, 'https://placeholder.local').pathname
    : new URL(value).pathname
  return pathname.endsWith('/') ? pathname : `${pathname}/`
}

function stripQueryAndHash(value) {
  return value.split(/[?#]/, 1)[0]
}

function resolveReference(reference, basePath) {
  const cleanReference = stripQueryAndHash(reference)
  if (cleanReference.length === 0 || cleanReference.startsWith('#')) {
    return undefined
  }

  if (/^https?:\/\//i.test(cleanReference)) {
    throw new Error(`External asset reference is not allowed: ${reference}`)
  }

  const pathname = cleanReference.startsWith('/')
    ? cleanReference
    : `${basePath}${cleanReference}`
  const normalizedPath = path.posix.normalize(pathname)
  if (!normalizedPath.startsWith(basePath)) {
    throw new Error(`Asset reference escapes the configured base path: ${reference}`)
  }

  return normalizedPath
}

function artifactPathForUrlPath(urlPath, basePath, artifactDirectory) {
  if (!urlPath.startsWith(basePath)) {
    throw new Error(`Asset path is outside the configured base path: ${urlPath}`)
  }

  const relativePath = urlPath.slice(basePath.length)
  if (relativePath.includes('..')) {
    throw new Error(`Asset path contains a parent traversal: ${urlPath}`)
  }

  return path.join(artifactDirectory, relativePath)
}

function expectedMimeType(assetPath) {
  const extension = path.extname(assetPath).toLowerCase()
  const types = MIME_TYPES.get(extension)
  if (types === undefined) {
    throw new Error(`No MIME type rule exists for ${assetPath}`)
  }
  return types
}

function assertMimeType(assetPath, contentType) {
  const actualType = contentType?.split(';', 1)[0].trim().toLowerCase()
  const expectedTypes = expectedMimeType(assetPath)
  if (actualType === undefined || !expectedTypes.includes(actualType)) {
    throw new Error(
      `${assetPath} returned MIME type ${contentType ?? '<missing>'}; expected ${expectedTypes.join(' or ')}`,
    )
  }
}

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

function extractHtmlReferences(html) {
  return [...html.matchAll(/(?:src|href)=["']([^"']+)["']/gi)]
    .map((match) => match[1])
    .filter((reference) => !reference.startsWith('#'))
}

function extractPrecacheReferences(serviceWorker) {
  return [...serviceWorker.matchAll(/\burl\s*:\s*["']([^"']+)["']/g)].map(
    (match) => match[1],
  )
}

async function readArtifact(artifactPath) {
  const buffer = await readFile(artifactPath)
  if (buffer.byteLength === 0) {
    throw new Error(`Generated artifact is empty: ${artifactPath}`)
  }
  return buffer
}

async function collectArtifactRecords(artifactDirectory, basePath) {
  const indexPath = path.join(artifactDirectory, 'index.html')
  const manifestPath = path.join(artifactDirectory, 'manifest.webmanifest')
  const serviceWorkerPath = path.join(artifactDirectory, 'sw.js')
  const indexBuffer = await readArtifact(indexPath)
  const manifestBuffer = await readArtifact(manifestPath)
  const serviceWorkerBuffer = await readArtifact(serviceWorkerPath)
  const indexHtml = indexBuffer.toString('utf8')
  const serviceWorker = serviceWorkerBuffer.toString('utf8')
  let manifest

  try {
    manifest = JSON.parse(manifestBuffer.toString('utf8'))
  } catch (error) {
    throw new Error(`Generated manifest is not valid JSON: ${error.message}`)
  }

  if (manifest.start_url !== basePath || manifest.scope !== basePath) {
    throw new Error(
      `Manifest base path mismatch: start_url=${manifest.start_url}, scope=${manifest.scope}, expected=${basePath}`,
    )
  }

  const records = new Map()
  const addRecord = (reference, source) => {
    const urlPath = resolveReference(reference, basePath)
    if (urlPath === undefined) {
      return
    }
    const artifactPath = artifactPathForUrlPath(urlPath, basePath, artifactDirectory)
    records.set(urlPath, { artifactPath, source })
  }

  records.set(`${basePath}index.html`, { artifactPath: indexPath, source: 'index.html' })
  records.set(`${basePath}manifest.webmanifest`, {
    artifactPath: manifestPath,
    source: 'manifest.webmanifest',
  })
  records.set(`${basePath}sw.js`, { artifactPath: serviceWorkerPath, source: 'sw.js' })

  for (const reference of extractHtmlReferences(indexHtml)) {
    addRecord(reference, 'index.html')
  }

  for (const icon of manifest.icons ?? []) {
    if (typeof icon.src !== 'string') {
      throw new Error('Manifest contains an icon without a string src')
    }
    addRecord(icon.src, 'manifest.webmanifest')
  }

  for (const reference of extractPrecacheReferences(serviceWorker)) {
    addRecord(reference, 'sw.js precache')
  }

  for (const { artifactPath, source } of records.values()) {
    await readArtifact(artifactPath).catch((error) => {
      throw new Error(`${source} references an invalid artifact: ${error.message}`)
    })
  }

  return { records, indexHtml }
}

function buildUrl(rootUrl, urlPath, attempt) {
  const url = new URL(urlPath, rootUrl)
  url.searchParams.set('pwa-validation', `${Date.now()}-${attempt}`)
  return url
}

async function fetchWithTimeout(url, timeoutMs) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store',
        Pragma: 'no-cache',
      },
      signal: controller.signal,
    })
  } finally {
    clearTimeout(timeout)
  }
}

function wait(delayMs) {
  return new Promise((resolve) => setTimeout(resolve, delayMs))
}

async function validateDeployedArtifacts(options, records, indexHtml, basePath) {
  const rootUrl = new URL(options.url)
  const rootBasePath = normalizeBasePath(options.url)
  if (rootBasePath !== basePath) {
    throw new Error(`Deployment URL base path ${rootBasePath} does not match artifact base path ${basePath}`)
  }

  const expectedFiles = new Map()
  for (const [urlPath, record] of records) {
    const buffer = await readArtifact(record.artifactPath)
    expectedFiles.set(urlPath, { buffer, hash: sha256(buffer) })
  }

  const requests = new Map(records)
  requests.set(rootBasePath, { artifactPath: path.join(options.artifactDirectory, 'index.html'), source: 'site root' })
  let lastError

  for (let attempt = 1; attempt <= options.attempts; attempt += 1) {
    try {
      const observedBuildScripts = []
      for (const [urlPath, record] of requests) {
        const requestUrl = buildUrl(rootUrl, urlPath, attempt)
        const response = await fetchWithTimeout(requestUrl, options.timeoutMs)
        const buffer = Buffer.from(await response.arrayBuffer())
        if (!response.ok) {
          throw new Error(`${urlPath} returned HTTP ${response.status}`)
        }
        if (buffer.byteLength === 0) {
          throw new Error(`${urlPath} returned an empty body`)
        }
        const mimePath = urlPath === rootBasePath ? `${rootBasePath}index.html` : urlPath
        assertMimeType(mimePath, response.headers.get('content-type'))

        const expected = expectedFiles.get(urlPath === rootBasePath ? `${basePath}index.html` : urlPath)
        if (expected !== undefined && sha256(buffer) !== expected.hash) {
          throw new Error(`${urlPath} content does not match the generated artifact`)
        }

        if (path.extname(urlPath).toLowerCase() === '.js') {
          observedBuildScripts.push(buffer.toString('utf8'))
        }

        if (urlPath === rootBasePath && buffer.toString('utf8') !== indexHtml) {
          throw new Error('Site root does not match the generated index.html')
        }
      }

      if (!observedBuildScripts.some((script) => script.includes(options.expectedBuildId))) {
        throw new Error(`Deployed JavaScript does not contain build identifier ${options.expectedBuildId}`)
      }

      console.log(`Validated deployed build ${options.expectedBuildId} on attempt ${attempt}`)
      return
    } catch (error) {
      lastError = error
      if (attempt === options.attempts) {
        break
      }
      console.warn(`Deployment validation attempt ${attempt} failed: ${error.message}`)
      await wait(options.delayMs)
    }
  }

  throw new Error(`Deployed artifact validation failed after ${options.attempts} attempts: ${lastError.message}`)
}

let validationContext = { arguments: process.argv.slice(2) }

async function main() {
  const options = parseArguments(process.argv.slice(2))
  validationContext = {
    artifactDirectory: options.artifactDirectory,
    url: options.url,
    expectedBuildId: options.expectedBuildId,
    attempts: options.attempts,
    timeoutMs: options.timeoutMs,
    delayMs: options.delayMs,
  }
  const basePath = normalizeBasePath(options.url ?? process.env.VITE_BASE_PATH ?? '/chemnitz-live/')
  const { records, indexHtml } = await collectArtifactRecords(options.artifactDirectory, basePath)

  if (options.expectedBuildId !== undefined) {
    const generatedScripts = [...records.values()]
      .filter(({ artifactPath }) => path.extname(artifactPath).toLowerCase() === '.js')
      .map(({ artifactPath }) => readArtifact(artifactPath).then((buffer) => buffer.toString('utf8')))
    const scripts = await Promise.all(generatedScripts)
    if (!scripts.some((script) => script.includes(options.expectedBuildId))) {
      throw new Error(`Generated JavaScript does not contain build identifier ${options.expectedBuildId}`)
    }
  }

  console.log(`Validated ${records.size} generated PWA assets`)
  if (options.url !== undefined) {
    await validateDeployedArtifacts(options, records, indexHtml, basePath)
  }
}

try {
  await main()
} catch (error) {
  const message = error instanceof Error ? error.message : String(error)
  console.error(`PWA artifact validation failed: ${message}`)
  console.error(`Validation context: ${JSON.stringify(validationContext)}`)
  if (error instanceof Error && error.stack !== undefined) {
    console.error(error.stack)
  }
  process.exitCode = 1
}
