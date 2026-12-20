import type { Leg, LngLat, Transport } from '../model/types'
import { storedRoad } from './roads'

const R = 6371 // km
const rad = (d: number) => (d * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI

export function distanceKm(a: LngLat, b: LngLat): number {
  const dLat = rad(b[1] - a[1])
  const dLng = rad(b[0] - a[0])
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Rota de grande círculo (o caminho real de um avião), com longitudes contínuas. */
export function greatCircle(a: LngLat, b: LngLat, n = 128): LngLat[] {
  const [l1, p1] = [rad(a[0]), rad(a[1])]
  const [l2, p2] = [rad(b[0]), rad(b[1])]
  const d = distanceKm(a, b) / R
  if (d < 1e-6) return [a, b]
  const pts: LngLat[] = []
  for (let i = 0; i <= n; i++) {
    const f = i / n
    const A = Math.sin((1 - f) * d) / Math.sin(d)
    const B = Math.sin(f * d) / Math.sin(d)
    const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2)
    const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2)
    const z = A * Math.sin(p1) + B * Math.sin(p2)
    pts.push([deg(Math.atan2(y, x)), deg(Math.atan2(z, Math.sqrt(x * x + y * y)))])
  }
  return unwrap(pts)
}

/** Curva suave entre duas cidades para transportes por terra e água. */
export function softCurve(a: LngLat, b: LngLat, n = 64, bend = 0.12): LngLat[] {
  const bb = unwrap([a, b])[1]
  const mx = (a[0] + bb[0]) / 2
  const my = (a[1] + bb[1]) / 2
  const dx = bb[0] - a[0]
  const dy = bb[1] - a[1]
  const c: LngLat = [mx - dy * bend, my + dx * bend]
  const pts: LngLat[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const u = 1 - t
    pts.push([u * u * a[0] + 2 * u * t * c[0] + t * t * bb[0], u * u * a[1] + 2 * u * t * c[1] + t * t * bb[1]])
  }
  return pts
}

/** Evita saltos de 360° na longitude (rotas que cruzam o antimeridiano). */
export function unwrap(pts: LngLat[]): LngLat[] {
  const out: LngLat[] = []
  let offset = 0
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) {
      const prev = pts[i - 1][0]
      const d = pts[i][0] - prev
      if (d > 180) offset -= 360
      else if (d < -180) offset += 360
    }
    out.push([pts[i][0] + offset, pts[i][1]])
  }
  return out
}

export const MAX_BEND = 0.6

/** Curvatura padrão de cada transporte (leve no avião, maior no barco). */
export function defaultBend(transport: Transport): number {
  if (transport === 'plane') return 0.12
  if (transport === 'boat') return 0.18
  if (transport === 'walk' || transport === 'bike') return 0.06
  return 0.1
}

export function bendOf(transport: Transport, leg?: Leg): number {
  const b = leg && leg.transport === transport && typeof leg.bend === 'number' ? leg.bend : defaultBend(transport)
  return Math.max(-MAX_BEND, Math.min(MAX_BEND, b))
}

/** Linha sem curva extra: grande círculo no avião, reta nos outros. */
function basePath(a: LngLat, b: LngLat, transport: Transport): LngLat[] {
  if (transport === 'plane') {
    // Alinha a rota com a longitude de partida (que pode estar fora de -180..180).
    const gc = greatCircle(a, b)
    const shift = Math.round((a[0] - gc[0][0]) / 360) * 360
    return gc.map(([x, y]) => [x + shift, y] as LngLat)
  }
  return softCurve(a, b, 64, 0)
}

/** Desloca a linha para o lado, no formato de uma parábola (máximo no meio). */
function bendPath(base: LngLat[], bend: number): LngLat[] {
  if (!bend || base.length < 2) return base
  const a = base[0]
  const b = base[base.length - 1]
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const n = base.length - 1
  return base.map(([x, y], i) => {
    const t = i / n
    const k = 4 * t * (1 - t) * 0.5 * bend
    return [x - dy * k, y + dx * k] as LngLat
  })
}

/** Ponto do meio da linha, onde fica a alça que o usuário arrasta. */
export function bendHandle(a: LngLat, b: LngLat, transport: Transport, leg?: Leg): LngLat {
  const p = bendPath(basePath(a, b, transport), bendOf(transport, leg))
  return p[Math.floor(p.length / 2)]
}

/** Converte a posição arrastada da alça em curvatura. */
export function bendFromHandle(a: LngLat, b: LngLat, transport: Transport, handle: LngLat): number {
  const base = basePath(a, b, transport)
  const mid = base[Math.floor(base.length / 2)]
  const bb = base[base.length - 1]
  const dx = bb[0] - base[0][0]
  const dy = bb[1] - base[0][1]
  const d2 = dx * dx + dy * dy
  if (!d2) return 0
  // A alça pode estar numa cópia do mundo vizinha.
  const hx = handle[0] + 360 * Math.round((mid[0] - handle[0]) / 360)
  const bend = (2 * ((hx - mid[0]) * -dy + (handle[1] - mid[1]) * dx)) / d2
  const r = Math.max(-MAX_BEND, Math.min(MAX_BEND, bend))
  // Perto de zero vira reta, para ficar fácil "desligar" a curva.
  return Math.abs(r) < 0.025 ? 0 : Math.round(r * 1000) / 1000
}

export function legPath(a: LngLat, b: LngLat, transport: Transport, leg?: Leg): LngLat[] {
  const road = leg && leg.transport === transport ? storedRoad(wrapLng(a), wrapLng(b), leg) : undefined
  if (road) {
    // A estrada vem em -180..180; desloca para a longitude contínua de `a`.
    const shift = Math.round((a[0] - road[0][0]) / 360) * 360
    return unwrap(road.map(([x, y]) => [x + shift, y] as LngLat))
  }
  return bendPath(basePath(a, b, transport), bendOf(transport, leg))
}

export interface Polyline {
  pts: LngLat[]
  /** Distâncias acumuladas em km. */
  cum: number[]
  length: number
}

export function polyline(pts: LngLat[]): Polyline {
  const cum = [0]
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + distanceKm(pts[i - 1], pts[i]))
  return { pts, cum, length: cum[cum.length - 1] }
}

function locate(pl: Polyline, f: number): { i: number; u: number } {
  const target = Math.max(0, Math.min(1, f)) * pl.length
  let lo = 0
  let hi = pl.cum.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (pl.cum[mid] <= target) lo = mid
    else hi = mid
  }
  const seg = pl.cum[hi] - pl.cum[lo]
  return { i: lo, u: seg > 0 ? (target - pl.cum[lo]) / seg : 0 }
}

export function pointAt(pl: Polyline, f: number): LngLat {
  if (pl.pts.length === 1 || pl.length === 0) return pl.pts[0]
  const { i, u } = locate(pl, f)
  const a = pl.pts[i]
  const b = pl.pts[Math.min(i + 1, pl.pts.length - 1)]
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]
}

export function sliceTo(pl: Polyline, f: number): LngLat[] {
  if (f <= 0) return [pl.pts[0], pl.pts[0]]
  if (f >= 1) return pl.pts
  const { i } = locate(pl, f)
  return [...pl.pts.slice(0, i + 1), pointAt(pl, f)]
}

export interface Bounds {
  minLng: number
  minLat: number
  maxLng: number
  maxLat: number
}

export function boundsOf(pts: LngLat[]): Bounds {
  const b = { minLng: Infinity, minLat: Infinity, maxLng: -Infinity, maxLat: -Infinity }
  for (const [x, y] of pts) {
    b.minLng = Math.min(b.minLng, x)
    b.maxLng = Math.max(b.maxLng, x)
    b.minLat = Math.min(b.minLat, y)
    b.maxLat = Math.max(b.maxLat, y)
  }
  return b
}

// Web Mercator, usado para escolher o zoom sem depender do mapa.
const mercY = (lat: number) => {
  const s = Math.sin(rad(Math.max(-85, Math.min(85, lat))))
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)
}

/** Zoom que faz os limites caberem numa área de w × h pixels CSS (tiles de 512 px). */
export function fitZoom(b: Bounds, w: number, h: number, padding = 0.2, maxZoom = 11): number {
  const dx = Math.max(1e-9, (b.maxLng - b.minLng) / 360)
  const dy = Math.max(1e-9, Math.abs(mercY(b.minLat) - mercY(b.maxLat)))
  const zx = Math.log2((w * (1 - padding * 2)) / 512 / dx)
  const zy = Math.log2((h * (1 - padding * 2)) / 512 / dy)
  return Math.max(0.5, Math.min(maxZoom, zx, zy))
}

export function centerOf(b: Bounds): LngLat {
  const y = (mercY(b.minLat) + mercY(b.maxLat)) / 2
  const lat = deg(Math.atan(Math.sinh(Math.PI * (1 - 2 * y))))
  return [(b.minLng + b.maxLng) / 2, lat]
}

/** Longitude de volta para -180..180 (as rotas são guardadas assim). */
export function wrapLng(c: LngLat): LngLat {
  const x = ((((c[0] + 180) % 360) + 360) % 360) - 180
  return [x, c[1]]
}
