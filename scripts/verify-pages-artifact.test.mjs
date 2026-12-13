import { createServer } from 'node:http'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { afterEach, describe, expect, it } from 'vitest'

const execFileAsync = promisify(execFile)
const validatorPath = path.resolve('scripts/verify-pages-artifact.mjs')
const buildId = 'abcdef1'

const files = {
  'index.html': `<!doctype html><html><head><link rel="stylesheet" href="/chemnitz-live/assets/app.css"><link rel="manifest" href="/chemnitz-live/manifest.webmanifest"></head><body><script type="module" src="/chemnitz-live/assets/app.js"></script></body></html>`,
  'manifest.webmanifest': JSON.stringify({
    name: 'Chemnitz Live',
    start_url: '/chemnitz-live/',
    scope: '/chemnitz-live/',
    icons: [{ src: '/chemnitz-live/icons/app.svg' }],
  }),
  'sw.js': `self.__WB_MANIFEST=[{url: '/chemnitz-live/index.html'}, {url: '/chemnitz-live/assets/app.css'}, {url: '/chemnitz-live/assets/app.js'}, {url: '/chemnitz-live/assets/app.woff2'}, {url: '/chemnitz-live/icons/app.svg'}, {url: '/chemnitz-live/manifest.webmanifest'}, {url: '/chemnitz-live/sw.js'}]`,
  'assets/app.css': '@font-face{font-family:App;src:url("/chemnitz-live/assets/app.woff2") format("woff2");}',
  'assets/app.js': `console.log('build-id:${buildId}')`,
  'assets/app.woff2': 'font-data',
  'icons/app.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>',
}

const contentTypes = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
}

async function createArtifact() {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'chemnitz-live-pages-'))
  for (const [relativePath, content] of Object.entries(files)) {
    const filePath = path.join(directory, relativePath)
    await mkdir(path.dirname(filePath), { recursive: true })
    await writeFile(filePath, content)
  }
  return directory
}

async function createLocalServer() {
  const server = createServer((request, response) => {
    const requestPath = new URL(request.url, 'http://127.0.0.1').pathname
    const relativePath = requestPath.replace(/^\/chemnitz-live\//, '') || 'index.html'
    const content = files[relativePath]
    if (content === undefined) {
      response.writeHead(404)
      response.end('not found')
      return
    }

    const extension = path.extname(relativePath)
    response.writeHead(200, { 'content-type': contentTypes[extension] })
    response.end(content)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  return {
    server,
    url: `http://127.0.0.1:${address.port}/chemnitz-live/`,
  }
}

let artifactDirectory
let localServer

afterEach(async () => {
  localServer?.server.close()
  localServer = undefined
  if (artifactDirectory !== undefined) {
    await rm(artifactDirectory, { recursive: true, force: true })
    artifactDirectory = undefined
  }
})

describe('Pages artifact remote validation', () => {
  it('validates a locally served artifact using remote MIME, hash, and build checks', async () => {
    artifactDirectory = await createArtifact()
    localServer = await createLocalServer()

    const result = await execFileAsync(process.execPath, [
      validatorPath,
      '--directory',
      artifactDirectory,
      '--url',
      localServer.url,
      '--expected-build-id',
      buildId,
      '--attempts',
      '1',
      '--timeout-ms',
      '2000',
      '--delay-ms',
      '0',
    ])

    expect(result.stdout).toContain(`Validated deployed build ${buildId}`)
    expect(result.stderr).toBe('')
  })
})
