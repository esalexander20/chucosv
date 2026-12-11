import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'ChucoSV — Cazadores de Estafas',
        short_name: 'ChucoSV',
        description: 'Detectá y derrotá estafas digitales en El Salvador.',
        lang: 'es',
        display: 'fullscreen',
        orientation: 'portrait',
        theme_color: '#07070d',
        background_color: '#07070d',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/([a-d]\.)?(basemaps|tiles)[^/]*\.cartocdn\.com\//,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'map', expiration: { maxEntries: 400 } },
          },
        ],
      },
    }),
  ],
})
