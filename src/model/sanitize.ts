import { DEFAULT_STYLE, fitGallery, MAX_NOTE, normalizeLegs, TRANSPORTS, type Leg, type Stop, type StopMedia, type Transport, type Trip } from './types'

/**
 * Tudo que entra de fora (backup, nuvem) passa por aqui: só campos conhecidos,
 * tipos e tamanhos checados. Um arquivo adulterado não consegue injetar nada.
 */
export const MAX_STOPS = 200
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const COLOR_RE = /^#[0-9A-Fa-f]{6}$/
const MEDIA_MIME_RE = /^(image|video)\/[a-z0-9.+-]{1,40}$/i

const str = (v: unknown, max: number): string | undefined => (typeof v === 'string' ? v.slice(0, max) : undefined)
const num = (v: unknown, min: number, max: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : undefined
const id = (v: unknown): string | undefined => (typeof v === 'string' && ID_RE.test(v) ? v : undefined)
const date = (v: unknown): string | undefined => (typeof v === 'string' && DATE_RE.test(v) ? v : undefined)
const obj = (v: unknown): Record<string, unknown> | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined)

export const isMediaMime = (m: unknown): m is string => typeof m === 'string' && MEDIA_MIME_RE.test(m)
export const isSafeId = (v: unknown): v is string => id(v) !== undefined

function media(v: unknown): StopMedia | undefined {
  const o = obj(v)
  if (!o) return
  const blobId = id(o.blobId)
  const kind = o.kind === 'photo' || o.kind === 'video' ? o.kind : undefined
  if (!blobId || !kind || !isMediaMime(o.mime)) return
  return {
    blobId,
    kind,
    mime: o.mime as string,
    takenAt: date(o.takenAt),
    duration: num(o.duration, 0, 60),
    width: num(o.width, 1, 20000),
    height: num(o.height, 1, 20000),
  }
}

function stop(v: unknown): Stop | undefined {
  const o = obj(v)
  if (!o || !Array.isArray(o.coord)) return
  const lng = num(o.coord[0], -540, 540)
  const lat = num(o.coord[1], -90, 90)
  const name = str(o.name, 120)
  if (lng === undefined || lat === undefined || !name) return
  const gallery = fitGallery([...(Array.isArray(o.gallery) ? o.gallery : []), ...(o.media ? [o.media] : [])]
    .map(media)
    .filter((m): m is StopMedia => !!m))
  return {
    id: id(o.id) ?? crypto.randomUUID(),
    name,
    detail: str(o.detail, 160),
    coord: [lng, lat],
    date: date(o.date),
    gallery: gallery.length ? gallery : undefined,
    kind: o.kind === 'mountain' ? 'mountain' : o.kind === 'city' ? 'city' : undefined,
    altitude: num(o.altitude, -500, 9000),
    note: str(o.note, MAX_NOTE)?.trim() || undefined,
    pause: o.pause === 'short' || o.pause === 'long' ? o.pause : undefined,
  }
}

const ROUTE_KEY_RE = /^(car|bike|foot):-?\d{1,3}\.\d{4},-?\d{1,2}\.\d{4};-?\d{1,3}\.\d{4},-?\d{1,2}\.\d{4}$/
/** Polyline codificada: só caracteres ASCII de 63 a 126. */
const POLYLINE_RE = /^[\x3f-\x7e]{2,8000}$/

function leg(v: unknown): Leg {
  const o = obj(v) ?? {}
  const t = o.transport
  const out: Leg = { transport: (TRANSPORTS as unknown[]).includes(t) ? (t as Transport) : 'plane' }
  if (o.straight === true) out.straight = true
  const bend = num(o.bend, -0.6, 0.6)
  if (bend !== undefined) out.bend = bend
  const r = obj(o.route)
  if (r && typeof r.key === 'string' && ROUTE_KEY_RE.test(r.key) && typeof r.line === 'string' && POLYLINE_RE.test(r.line)) {
    out.route = { key: r.key, line: r.line }
    const km = num(r.km, 0, 50000)
    if (km !== undefined) out.route.km = km
  }
  return out
}

export function sanitizeTrip(v: unknown): Trip | undefined {
  const o = obj(v)
  if (!o) return
  const tripId = id(o.id)
  if (!tripId || !Array.isArray(o.stops)) return
  const stops = o.stops.slice(0, MAX_STOPS).map(stop).filter((s): s is Stop => !!s)
  const legsIn = Array.isArray(o.legs) ? o.legs : []
  const legs = legsIn.slice(0, MAX_STOPS).map(leg)
  const st = obj(o.style) ?? {}
  const now = Date.now()
  return {
    id: tripId,
    title: str(o.title, 120) ?? '',
    createdAt: num(o.createdAt, 0, now + 864e5) ?? now,
    updatedAt: num(o.updatedAt, 0, now + 864e5) ?? now,
    stops,
    legs: normalizeLegs(stops, legs),
    style: {
      map: st.map === 'dark' || st.map === 'colorful' || st.map === 'light' || st.map === 'satellite' ? st.map : DEFAULT_STYLE.map,
      routeColor: typeof st.routeColor === 'string' && COLOR_RE.test(st.routeColor) ? st.routeColor : DEFAULT_STYLE.routeColor,
      speed: num(st.speed, 0.25, 4) ?? DEFAULT_STYLE.speed,
      relief: st.relief === false ? false : true,
      zoom: st.zoom === 'close' || st.zoom === 'closer' || st.zoom === 'normal' ? st.zoom : undefined,
      aspect: st.aspect === '1:1' ? '1:1' : '9:16',
      music: st.music === 'chill' || st.music === 'none' ? st.music : undefined,
      ...(st.hideAiCredit === true ? { hideAiCredit: true } : {}),
    },
    source: o.source === 'google' ? 'google' : 'manual',
    ...(cleanAiName(o.aiBy) ? { aiBy: cleanAiName(o.aiBy) } : {}),
  }
}

/** Nome curto da IA, só letras, números, espaço, ponto e hífen. */
export function cleanAiName(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined
  const s = v.replace(/[^\p{L}\p{N} .\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 30)
  return s.length >= 2 ? s : undefined
}
