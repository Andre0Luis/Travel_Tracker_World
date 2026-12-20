import type { Leg, LngLat, Transport } from '../model/types'
import { distanceKm } from './geo'

/**
 * Trechos por terra seguem a estrada (ou trilha) real, calculada pelo OSRM do
 * FOSSGIS em routing.openstreetmap.de, com dados do OpenStreetMap. A rota fica
 * guardada no próprio trecho, como polyline codificada, para funcionar offline
 * e no vídeo exportado.
 */
export type RoadProfile = 'car' | 'bike' | 'foot'

const ENDPOINT = 'https://routing.openstreetmap.de'

/** Acima disso o OSRM demora demais ou não existe estrada; fica a curva. */
const MAX_KM: Record<RoadProfile, number> = { car: 6000, bike: 800, foot: 150 }

/** Pontos guardados por trecho, depois de simplificar. */
const MAX_POINTS = 400

export function roadProfile(t: Transport): RoadProfile | undefined {
  if (t === 'car' || t === 'van' || t === 'bus') return 'car'
  if (t === 'bike') return 'bike'
  if (t === 'walk') return 'foot'
  return undefined
}

/** Chave que identifica a rota: muda se as pontas ou o modo mudarem. */
export function routeKey(a: LngLat, b: LngLat, profile: RoadProfile): string {
  const f = (c: LngLat) => `${c[0].toFixed(4)},${c[1].toFixed(4)}`
  return `${profile}:${f(a)};${f(b)}`
}

/** O trecho deve seguir a estrada? (Transporte por terra e o usuário não desligou.) */
export function wantsRoad(leg: Leg | undefined): RoadProfile | undefined {
  if (!leg || leg.straight) return undefined
  return roadProfile(leg.transport)
}

/** Rota já calculada para estas pontas, se houver. */
export function storedRoad(a: LngLat, b: LngLat, leg: Leg | undefined): LngLat[] | undefined {
  const profile = wantsRoad(leg)
  if (!profile || !leg?.route) return
  if (leg.route.key !== routeKey(a, b, profile)) return
  const pts = decodePolyline(leg.route.line)
  return pts.length >= 2 ? pts : undefined
}

export function needsRoad(a: LngLat, b: LngLat, leg: Leg | undefined): string | undefined {
  const profile = wantsRoad(leg)
  if (!profile) return
  if (distanceKm(a, b) > MAX_KM[profile] || distanceKm(a, b) < 0.2) return
  const key = routeKey(a, b, profile)
  return leg?.route?.key === key ? undefined : key
}

export async function fetchRoad(a: LngLat, b: LngLat, profile: RoadProfile, signal?: AbortSignal): Promise<Leg['route'] | null> {
  const coords = `${a[0].toFixed(5)},${a[1].toFixed(5)};${b[0].toFixed(5)},${b[1].toFixed(5)}`
  const mode = profile === 'car' ? 'driving' : profile === 'bike' ? 'cycling' : 'foot'
  const url = `${ENDPOINT}/routed-${profile}/route/v1/${mode}/${coords}?overview=full&geometries=geojson&steps=false`
  const res = await fetch(url, { signal })
  if (!res.ok) return null
  const data = (await res.json()) as { code?: string; routes?: { distance?: number; geometry?: { coordinates?: unknown } }[] }
  const r = data.routes?.[0]
  const raw = r?.geometry?.coordinates
  if (data.code !== 'Ok' || !Array.isArray(raw)) return null
  const pts = raw.filter(
    (p): p is LngLat => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]),
  )
  if (pts.length < 2) return null
  // Liga a estrada aos pontos exatos das paradas (o OSRM encaixa na via mais próxima).
  const line = simplify([a, ...pts, b], MAX_POINTS)
  return { key: routeKey(a, b, profile), line: encodePolyline(line), km: Math.round((r?.distance ?? 0) / 100) / 10 }
}

/** Douglas-Peucker com tolerância crescente até caber em `max` pontos. */
export function simplify(pts: LngLat[], max: number): LngLat[] {
  if (pts.length <= max) return pts
  let tol = 0.00005
  let out = pts
  while (out.length > max && tol < 1) {
    out = dp(pts, tol)
    tol *= 2
  }
  return out
}

function dp(pts: LngLat[], tol: number): LngLat[] {
  const keep = new Uint8Array(pts.length)
  keep[0] = keep[pts.length - 1] = 1
  const stack: [number, number][] = [[0, pts.length - 1]]
  while (stack.length) {
    const [s, e] = stack.pop()!
    let best = -1
    let bestD = tol
    const [ax, ay] = pts[s]
    const [bx, by] = pts[e]
    const dx = bx - ax
    const dy = by - ay
    const len2 = dx * dx + dy * dy
    for (let i = s + 1; i < e; i++) {
      const [px, py] = pts[i]
      let u = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0
      u = Math.max(0, Math.min(1, u))
      const d = Math.hypot(px - (ax + u * dx), py - (ay + u * dy))
      if (d > bestD) {
        bestD = d
        best = i
      }
    }
    if (best > 0) {
      keep[best] = 1
      stack.push([s, best], [best, e])
    }
  }
  return pts.filter((_, i) => keep[i])
}

/** Formato "encoded polyline" do Google (precisão 5): compacto e sem arrays aninhados (o Firestore não aceita). */
export function encodePolyline(pts: LngLat[]): string {
  let out = ''
  let plat = 0
  let plng = 0
  const enc = (v: number) => {
    let x = v < 0 ? ~(v << 1) : v << 1
    while (x >= 0x20) {
      out += String.fromCharCode((0x20 | (x & 0x1f)) + 63)
      x >>= 5
    }
    out += String.fromCharCode(x + 63)
  }
  for (const [lng, lat] of pts) {
    const ilat = Math.round(lat * 1e5)
    const ilng = Math.round(lng * 1e5)
    enc(ilat - plat)
    enc(ilng - plng)
    plat = ilat
    plng = ilng
  }
  return out
}

export function decodePolyline(s: string): LngLat[] {
  const pts: LngLat[] = []
  let i = 0
  let lat = 0
  let lng = 0
  const dec = (): number | undefined => {
    let shift = 0
    let res = 0
    let b: number
    do {
      if (i >= s.length) return undefined
      b = s.charCodeAt(i++) - 63
      res |= (b & 0x1f) << shift
      shift += 5
    } while (b >= 0x20 && shift < 35)
    return res & 1 ? ~(res >> 1) : res >> 1
  }
  while (i < s.length) {
    const dlat = dec()
    const dlng = dec()
    if (dlat === undefined || dlng === undefined) break
    lat += dlat
    lng += dlng
    pts.push([lng / 1e5, lat / 1e5])
  }
  return pts
}
