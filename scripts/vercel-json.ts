// Gera vercel.json a partir de csp.ts (rode: npx tsx scripts/vercel-json.ts)
import { writeFileSync } from 'node:fs'
import { SECURITY_HEADERS } from '../csp.ts'

const config = {
  $schema: 'https://openapi.vercel.sh/vercel.json',
  framework: 'vite',
  buildCommand: 'npm run build',
  outputDirectory: 'dist',
  // O login do Firebase roda em /__/auth no próprio domínio (ver src/cloud/config.ts).
  rewrites: [
    { source: '/__/auth/:path*', destination: 'https://travel-tracker-world.firebaseapp.com/__/auth/:path*' },
    { source: '/__/firebase/:path*', destination: 'https://travel-tracker-world.firebaseapp.com/__/firebase/:path*' },
  ],
  headers: [
    // As páginas do Firebase em /__/ trazem os próprios cabeçalhos; o resto recebe os nossos.
    { source: '/((?!__/).*)', headers: Object.entries(SECURITY_HEADERS).map(([key, value]) => ({ key, value })) },
    { source: '/assets/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
    { source: '/llms.txt', headers: [{ key: 'Content-Type', value: 'text/plain; charset=utf-8' }] },
  ],
}
writeFileSync(new URL('../vercel.json', import.meta.url), JSON.stringify(config, null, 2) + '\n')
