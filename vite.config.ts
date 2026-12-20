import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { CSP } from './csp.ts'

// Caminhos relativos: o mesmo build roda no GitHub Pages (/Travel_Tracker_World/),
// na Vercel ou em qualquer hospedagem estática.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 1600 },
  plugins: [
    react(),
    {
      // CSP como <meta> só no build (o GitHub Pages não deixa definir cabeçalhos).
      name: 'csp-meta',
      apply: 'build',
      transformIndexHtml: (html) => html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
    },
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Travel Tracker World',
        short_name: 'Travel Tracker',
        description: 'Every Second Counts. Turn your trip into a route video.',
        theme_color: '#14213D',
        background_color: '#FBF8F3',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        // O login do Google passa por /__/auth/ (repassado ao Firebase): o app offline não pode responder por ele.
        navigateFallbackDenylist: [/\/__\//],
        runtimeCaching: [
          {
            // Estilos, fontes e tiles do OpenFreeMap: usa a rede, cai para o cache offline.
            urlPattern: /^https:\/\/tiles\.openfreemap\.org\//,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'openfreemap',
              expiration: { maxEntries: 3000, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      },
    }),
  ],
})
