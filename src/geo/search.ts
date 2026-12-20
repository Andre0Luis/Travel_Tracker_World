import type { LngLat } from '../model/types'

/**
 * Busca de lugares no Photon (komoot), aberto e baseado no OpenStreetMap.
 * Só o texto digitado (ou a coordenada de uma parada, no reverso) sai do aparelho.
 */
const PHOTON = 'https://photon.komoot.io'

export interface Place {
  name: string
  detail?: string
  coord: LngLat
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] }
  properties: {
    name?: string
    city?: string
    county?: string
    state?: string
    country?: string
    osm_value?: string
    type?: string
  }
}

function photonLang(locale: string): string {
  // Photon traduz para poucos idiomas; para os outros usa o nome local.
  const base = locale.slice(0, 2)
  return ['en', 'de', 'fr'].includes(base) ? base : 'default'
}

function toPlace(f: PhotonFeature): Place | null {
  const p = f.properties
  const name = p.name ?? p.city ?? p.county ?? p.state
  if (!name) return null
  const parts = [p.state, p.country].filter((x): x is string => !!x && x !== name)
  return { name, detail: parts.join(', ') || undefined, coord: f.geometry.coordinates }
}

const COORD_RE = /^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/

export async function searchPlaces(q: string, locale: string, signal?: AbortSignal): Promise<Place[]> {
  const m = COORD_RE.exec(q)
  if (m) {
    // Coordenadas digitadas ("lat, lng") funcionam mesmo sem busca.
    const lat = Number(m[1])
    const lng = Number(m[2])
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      const named = await reversePlace([lng, lat], locale, signal).catch(() => null)
      return [named ?? { name: `${lat.toFixed(3)}, ${lng.toFixed(3)}`, coord: [lng, lat] }]
    }
  }
  const url = new URL(PHOTON + '/api/')
  url.searchParams.set('q', q)
  url.searchParams.set('limit', '8')
  url.searchParams.set('lang', photonLang(locale))
  for (const l of ['city', 'locality', 'district', 'county', 'state', 'country']) url.searchParams.append('layer', l)
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`search ${res.status}`)
  const json = (await res.json()) as { features: PhotonFeature[] }
  const seen = new Set<string>()
  const out: Place[] = []
  for (const f of json.features) {
    const p = toPlace(f)
    if (!p) continue
    const key = p.name + '|' + (p.detail ?? '')
    if (seen.has(key)) continue
    seen.add(key)
    out.push(p)
  }
  return out
}

export async function reversePlace(coord: LngLat, locale: string, signal?: AbortSignal): Promise<Place | null> {
  const url = new URL(PHOTON + '/reverse')
  url.searchParams.set('lon', String(coord[0]))
  url.searchParams.set('lat', String(coord[1]))
  url.searchParams.set('lang', photonLang(locale))
  url.searchParams.set('limit', '1')
  for (const l of ['city', 'locality', 'district', 'county']) url.searchParams.append('layer', l)
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`reverse ${res.status}`)
  const json = (await res.json()) as { features: PhotonFeature[] }
  const f = json.features[0]
  if (!f) return null
  const p = toPlace(f)
  return p ? { ...p, coord } : null
}
