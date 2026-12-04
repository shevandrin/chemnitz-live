import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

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
    plugins: [
      react(),
      VitePWA({
        registerType: 'prompt',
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
          theme_color: '#174a5b',
          background_color: '#e8f0f3',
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
