import type { Map as MLMap } from 'maplibre-gl'
import { boundsOf, legPath, unwrap } from '../geo/geo'
import type { Trip } from '../model/types'
import { createMap, projector, waitIdle } from './stage'
import { MAP_STYLES } from './styles'

/**
 * Miniaturas com o mapa de verdade: um único mapa escondido desenha cada
 * roteiro, a imagem vai para o Cache Storage e só é refeita quando o roteiro muda.
 */
const W = 640
const H = 360
const CACHE = 'ttw-thumbs-v1'

let map: MLMap | null = null
let mapStyle = ''
let queue: Promise<unknown> = Promise.resolve()

export function thumbKey(trip: Trip): string {
  const sig = JSON.stringify([
    trip.stops.map((s) => s.coord.map((x) => x.toFixed(3))),
    trip.legs.map((l) => [l.transport, l.straight ? 1 : 0, l.route?.key ?? '']),
    trip.style.map,
    trip.style.routeColor,
  ])
  let h = 2166136261
  for (let i = 0; i < sig.length; i++) h = Math.imul(h ^ sig.charCodeAt(i), 16777619)
  return (h >>> 0).toString(36)
}

const cacheUrl = (trip: Trip) => `/__thumbs/${encodeURIComponent(trip.id)}?k=${thumbKey(trip)}`

async function cached(trip: Trip): Promise<Blob | undefined> {
  if (!('caches' in window)) return
  const c = await caches.open(CACHE)
  const r = await c.match(cacheUrl(trip))
  return r ? r.blob() : undefined
}

async function store(trip: Trip, blob: Blob) {
  if (!('caches' in window)) return
  const c = await caches.open(CACHE)
  // Tira as versões antigas desta viagem.
  for (const req of await c.keys()) if (new URL(req.url).pathname === `/__thumbs/${encodeURIComponent(trip.id)}`) await c.delete(req)
  await c.put(cacheUrl(trip), new Response(blob, { headers: { 'content-type': blob.type } }))
}

function ensureMap(styleUrl: string): MLMap {
  if (!map) {
    const el = document.createElement('div')
    el.setAttribute('aria-hidden', 'true')
    el.style.cssText = `position:fixed;left:-${W * 2}px;top:0;width:${W}px;height:${H}px;pointer-events:none;`
    document.body.appendChild(el)
    map = createMap({ container: el, styleUrl, camera: { center: [0, 0], zoom: 1 }, preserveDrawingBuffer: true, pixelRatio: 1, attribution: false, relief: true })
    mapStyle = styleUrl
  } else if (mapStyle !== styleUrl) {
    map.setStyle(styleUrl)
    mapStyle = styleUrl
  }
  return map
}

async function render(trip: Trip): Promise<Blob | undefined> {
  const def = MAP_STYLES[trip.style.map] ?? MAP_STYLES.light
  const m = ensureMap(def.url)
  if (!m.loaded()) await new Promise<void>((r) => (m.loaded() ? r() : m.once('load', () => r())))
  const coords = unwrap(trip.stops.map((s) => s.coord))
  const paths = coords.slice(1).map((c, i) => legPath(coords[i], c, trip.legs[i]?.transport ?? 'plane', trip.legs[i]))
  const b = boundsOf(paths.length ? paths.flat() : coords)
  const pad = 0.01
  m.fitBounds(
    [
      [b.minLng - pad, b.minLat - pad],
      [b.maxLng + pad, b.maxLat + pad],
    ],
    { padding: { top: 40, bottom: 40, left: 50, right: 50 }, maxZoom: 11, animate: false },
  )
  await waitIdle(m, 6000)
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(m.getCanvas(), 0, 0, W, H)
  const P = projector(m)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const path of paths) {
    ctx.beginPath()
    path.forEach((c, i) => {
      const p = P(c)
      if (i) ctx.lineTo(p.x, p.y)
      else ctx.moveTo(p.x, p.y)
    })
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'
    ctx.lineWidth = 6
    ctx.stroke()
    ctx.strokeStyle = trip.style.routeColor
    ctx.lineWidth = 3.5
    ctx.stroke()
  }
  trip.stops.forEach((s, i) => {
    const p = P(coords[i])
    ctx.beginPath()
    ctx.arc(p.x, p.y, s.kind === 'mountain' ? 6.5 : 5.5, 0, Math.PI * 2)
    ctx.fillStyle = s.kind === 'mountain' ? '#C2410C' : '#0E7C86'
    ctx.fill()
    ctx.lineWidth = 2.5
    ctx.strokeStyle = '#FFFFFF'
    ctx.stroke()
  })
  return new Promise((r) => canvas.toBlob((bl) => r(bl ?? undefined), 'image/webp', 0.82))
}

/** URL de objeto da miniatura (do cache ou recém-desenhada). */
export function tripSnapshot(trip: Trip): Promise<string | undefined> {
  if (trip.stops.length < 1) return Promise.resolve(undefined)
  const job = queue.then(async () => {
    const hit = await cached(trip).catch(() => undefined)
    if (hit) return URL.createObjectURL(hit)
    const blob = await render(trip).catch(() => undefined)
    if (!blob) return
    await store(trip, blob).catch(() => {})
    return URL.createObjectURL(blob)
  })
  queue = job.catch(() => {})
  return job
}
