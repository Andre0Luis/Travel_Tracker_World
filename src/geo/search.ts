import type { LngLat, StopKind } from '../model/types'

/**
 * Busca de lugares no Photon (komoot), aberto e baseado no OpenStreetMap.
 * Só o texto digitado (ou a coordenada de uma parada, no reverso) sai do aparelho.
 */
const PHOTON = 'https://photon.komoot.io'

export interface Place {
  name: string
  detail?: string
  coord: LngLat
  kind?: StopKind
}

/** Picos, vulcões e serras do OpenStreetMap viram paradas do tipo montanha. */
const MOUNTAIN_VALUES = new Set(['peak', 'volcano', 'mountain_range', 'ridge', 'hill', 'saddle', 'rock', 'cliff'])

interface PhotonFeature {
  geometry: { coordinates: [number, number] }
  properties: {
    name?: string
    city?: string
    county?: string
    state?: string
    country?: string
    osm_key?: string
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
  const mountain = p.osm_key === 'natural' && !!p.osm_value && MOUNTAIN_VALUES.has(p.osm_value)
  return { name, detail: parts.join(', ') || undefined, coord: f.geometry.coordinates, kind: mountain ? 'mountain' : undefined }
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
  for (const l of ['city', 'locality', 'district', 'county', 'state', 'country', 'other']) url.searchParams.append('layer', l)
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`search ${res.status}`)
  const json = (await res.json()) as { features: PhotonFeature[] }
  const seen = new Set<string>()
  const out: Place[] = []
  for (const f of json.features) {
    // Da camada "other" só interessam montanhas (não lojas, ruas e afins).
    const isArea = ['city', 'locality', 'district', 'county', 'state', 'country'].includes(f.properties.type ?? '')
    const p = toPlace(f)
    if (!p || (!isArea && p.kind !== 'mountain')) continue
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

/** Altitude do terreno (modelo de 90 m do Copernicus, via Open-Meteo). Só a coordenada sai do aparelho. */
export async function elevationOf(coord: LngLat, signal?: AbortSignal): Promise<number | undefined> {
  const url = new URL('https://api.open-meteo.com/v1/elevation')
  url.searchParams.set('latitude', coord[1].toFixed(5))
  url.searchParams.set('longitude', coord[0].toFixed(5))
  const res = await fetch(url, { signal })
  if (!res.ok) return undefined
  const json = (await res.json()) as { elevation?: number[] }
  const e = json.elevation?.[0]
  return typeof e === 'number' && Number.isFinite(e) ? Math.round(e) : undefined
}
