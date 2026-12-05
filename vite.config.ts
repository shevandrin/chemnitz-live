import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'node:fs'

interface PackageMetadata {
  version: string
}

const packageMetadata = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as PackageMetadata

function getBuildIdentifier(): string {
  const buildSource = process.env.GITHUB_SHA?.trim() || process.env.VITE_BUILD_ID?.trim()
  return buildSource === undefined || buildSource.length === 0
    ? 'local'
    : buildSource.slice(0, 7)
}

function normalizeBasePath(value: string): string {
  if (value === '/') {
    return value
  }

  return `/${value.replace(/^\/+|\/+$/g, '')}/`
}

export default defineConfig(({ mode }) => {
  const base = normalizeBasePath(
    process.env.VITE_BASE_PATH ?? (mode === 'production' ? '/chemnitz-live/' : '/'),
  )

  return {
    base,
    define: {
      __APP_VERSION__: JSON.stringify(packageMetadata.version),
      __BUILD_ID__: JSON.stringify(getBuildIdentifier()),
    },
    build: {
      assetsInlineLimit: 0,
    },
    plugins: [
      react(),
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        includeAssets: [
          'favicon.png',
          'icons/apple-touch-icon.png',
          'icons/icon-192.png',
          'icons/icon-512.png',
          'icons/icon-maskable.png',
        ],
        manifest: {
          name: 'Chemnitz Live',
          short_name: 'Chemnitz Live',
          description: 'Echtzeit-Abfahrten des öffentlichen Nahverkehrs in Chemnitz.',
          lang: 'de',
          display: 'standalone',
          start_url: base,
          scope: base,
          theme_color: '#090909',
          background_color: '#090909',
          icons: [
            {
              src: 'icons/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: 'icons/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: 'icons/icon-maskable.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
          runtimeCaching: [],
        },
      }),
    ],
  }
})
