import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import vercel from './vercel.json' with { type: 'json' }

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      injectRegister: 'script-defer',
      registerType: 'prompt',
      workbox: {
        importScripts: ['/push-worker.js'],
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ['**/*.{html,js,css,woff2,svg,png,webmanifest,txt}'],
        cleanupOutdatedCaches: true,
      },
      manifest: {
        name: 'Phase 10 Super Punkte Rechner',
        short_name: 'Phase 10 Super Punkte Rechner',
        description: 'Phasen, Punkte und Spielstände für eure Kartenrunde.',
        lang: 'de',
        id: '/',
        start_url: '/',
        display: 'standalone',
        background_color: '#0d1327',
        theme_color: '#0d1327',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
    }),
  ],
  preview: {
    headers: Object.fromEntries(vercel.headers[0].headers.map(({ key, value }) => [key, value])),
  },
})
