import type { LngLat, StopKind } from '../model/types'

/**
 * Busca de lugares no Photon (komoot), aberto e baseado no OpenStreetMap.
 * Se o Photon cair, usa o Nominatim (OpenStreetMap) como reserva.
 * Só o texto digitado (ou a coordenada de uma parada, no reverso) sai do aparelho.
 */
const PHOTON = 'https://photon.komoot.io'
const NOMINATIM = 'https://nominatim.openstreetmap.org'

/** Photon fora do ar: evita tentar de novo a cada letra por alguns minutos. */
let photonDownUntil = 0
export const photonDown = () => Date.now() < photonDownUntil

export class SearchNeedsSubmit extends Error {
  constructor() {
    super('search needs submit')
    this.name = 'SearchNeedsSubmit'
  }
}

async function photonFetch(url: URL, signal?: AbortSignal): Promise<Response> {
  const timeout = AbortSignal.timeout(6000)
  const sig = signal ? AbortSignal.any([signal, timeout]) : timeout
  try {
    const res = await fetch(url, { signal: sig })
    if (res.status >= 500) throw new Error(`photon ${res.status}`)
    return res
  } catch (e) {
    if (signal?.aborted) throw e
    photonDownUntil = Date.now() + 5 * 60_000
    throw e
  }
}

// O Nominatim pede no máximo 1 pedido por segundo e nada de autocompletar:
// os pedidos entram numa fila, e a caixa de busca só usa ao apertar Enter.
let nominatimQueue: Promise<unknown> = Promise.resolve()
function nominatimFetch(url: URL, signal?: AbortSignal): Promise<Response> {
  const run = nominatimQueue.then(async () => {
    signal?.throwIfAborted()
    const res = await fetch(url, { signal, headers: { Accept: 'application/json' } })
    await new Promise((r) => setTimeout(r, 1100))
    return res
  })
  nominatimQueue = run.catch(() => undefined)
  return run
}

interface NominatimItem {
  lat: string
  lon: string
  name?: string
  category?: string
  type?: string
  addresstype?: string
  address?: Record<string, string | undefined>
}

const NOMINATIM_AREAS = new Set(['city', 'town', 'village', 'hamlet', 'municipality', 'suburb', 'county', 'state', 'region', 'country', 'island', 'province'])

function fromNominatim(x: NominatimItem): Place | null {
  const a = x.address ?? {}
  const name = x.name || a.city || a.town || a.village || a.municipality || a.county || a.state
  if (!name) return null
  const mountain = x.category === 'natural' && !!x.type && MOUNTAIN_VALUES.has(x.type)
  if (!mountain && !NOMINATIM_AREAS.has(x.addresstype ?? '')) return null
  const parts = [a.state, a.country].filter((p): p is string => !!p && p !== name)
  const lng = Number(x.lon)
  const lat = Number(x.lat)
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null
  return { name, detail: parts.join(', ') || undefined, coord: [lng, lat], kind: mountain ? 'mountain' : undefined }
}

async function nominatimSearch(q: string, locale: string, signal?: AbortSignal): Promise<Place[]> {
  const url = new URL(NOMINATIM + '/search')
  url.searchParams.set('q', q)
  url.searchParams.set('format', 'jsonv2')
  url.searchParams.set('addressdetails', '1')
  url.searchParams.set('limit', '10')
  url.searchParams.set('accept-language', locale)
  const res = await nominatimFetch(url, signal)
  if (!res.ok) throw new Error(`nominatim ${res.status}`)
  const items = (await res.json()) as NominatimItem[]
  return dedupe(items.map(fromNominatim))
}

async function nominatimReverse(coord: LngLat, locale: string, signal?: AbortSignal): Promise<Place | null> {
  const url = new URL(NOMINATIM + '/reverse')
  url.searchParams.set('lon', String(coord[0]))
  url.searchParams.set('lat', String(coord[1]))
  url.searchParams.set('format', 'jsonv2')
  url.searchParams.set('zoom', '10')
  url.searchParams.set('addressdetails', '1')
  url.searchParams.set('accept-language', locale)
  const res = await nominatimFetch(url, signal)
  if (!res.ok) throw new Error(`nominatim ${res.status}`)
  const x = (await res.json()) as NominatimItem
  const a = x.address ?? {}
  const name = a.city || a.town || a.village || a.municipality || a.county || x.name
  if (!name) return null
  const parts = [a.state, a.country].filter((p): p is string => !!p && p !== name)
  return { name, detail: parts.join(', ') || undefined, coord }
}

function dedupe(list: (Place | null)[]): Place[] {
  const seen = new Set<string>()
  const out: Place[] = []
  for (const p of list) {
    if (!p) continue
    const key = p.name + '|' + (p.detail ?? '')
    if (seen.has(key)) continue
    seen.add(key)
    out.push(p)
  }
  return out
}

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

/**
 * Busca lugares. Com `typing: true` (enquanto a pessoa digita) não usa a reserva:
 * se o Photon estiver fora, lança SearchNeedsSubmit para a caixa pedir um Enter.
 */
export async function searchPlaces(q: string, locale: string, signal?: AbortSignal, opts: { typing?: boolean } = {}): Promise<Place[]> {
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
  if (!photonDown()) {
    try {
      return await photonSearch(q, locale, signal)
    } catch (e) {
      if (signal?.aborted) throw e
    }
  }
  if (opts.typing) throw new SearchNeedsSubmit()
  return nominatimSearch(q, locale, signal)
}

async function photonSearch(q: string, locale: string, signal?: AbortSignal): Promise<Place[]> {
  const url = new URL(PHOTON + '/api/')
  url.searchParams.set('q', q)
  url.searchParams.set('limit', '8')
  url.searchParams.set('lang', photonLang(locale))
  for (const l of ['city', 'locality', 'district', 'county', 'state', 'country', 'other']) url.searchParams.append('layer', l)
  const res = await photonFetch(url, signal)
  if (!res.ok) throw new Error(`search ${res.status}`)
  const json = (await res.json()) as { features: PhotonFeature[] }
  return dedupe(
    json.features.map((f) => {
      // Da camada "other" só interessam montanhas (não lojas, ruas e afins).
      const isArea = ['city', 'locality', 'district', 'county', 'state', 'country'].includes(f.properties.type ?? '')
      const p = toPlace(f)
      return p && (isArea || p.kind === 'mountain') ? p : null
    }),
  )
}

export async function reversePlace(coord: LngLat, locale: string, signal?: AbortSignal): Promise<Place | null> {
  if (!photonDown()) {
    try {
      return await photonReverse(coord, locale, signal)
    } catch (e) {
      if (signal?.aborted) throw e
    }
  }
  return nominatimReverse(coord, locale, signal)
}

async function photonReverse(coord: LngLat, locale: string, signal?: AbortSignal): Promise<Place | null> {
  const url = new URL(PHOTON + '/reverse')
  url.searchParams.set('lon', String(coord[0]))
  url.searchParams.set('lat', String(coord[1]))
  url.searchParams.set('lang', photonLang(locale))
  url.searchParams.set('limit', '1')
  for (const l of ['city', 'locality', 'district', 'county']) url.searchParams.append('layer', l)
  const res = await photonFetch(url, signal)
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
