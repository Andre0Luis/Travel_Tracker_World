import type { LngLat, Transport } from '../model/types'

/**
 * Leitura dos três formatos da Linha do tempo do Google:
 * - Android (no aparelho): { semanticSegments: [...] }, coordenadas "lat°, lng°"
 * - iPhone (no aparelho): [ ... ] com "geo:lat,lng"
 * - Takeout antigo: { timelineObjects: [...] } com latitudeE7/longitudeE7
 * Tudo vira visitas e deslocamentos no mesmo formato.
 */

export interface Visit {
  start: number
  end: number
  coord: LngLat
  /** Nome do lugar (só o Takeout antigo traz). */
  name?: string
}

export interface Move {
  start: number
  end: number
  from?: LngLat
  to?: LngLat
  transport: Transport | null
  meters?: number
}

export interface TimelineData {
  format: 'android' | 'ios' | 'takeout'
  visits: Visit[]
  moves: Move[]
}

export class TimelineFormatError extends Error {}

const NUM = /-?\d+(?:\.\d+)?/g

/** "-23.5505°, -46.6333°" ou "geo:-23.5505,-46.6333" → [lng, lat] */
export function parseLatLng(s: unknown): LngLat | undefined {
  if (typeof s !== 'string') return undefined
  const m = s.match(NUM)
  if (!m || m.length < 2) return undefined
  const lat = Number(m[0])
  const lng = Number(m[1])
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return undefined
  return [lng, lat]
}

function e7(loc: { latitudeE7?: number; longitudeE7?: number } | undefined): LngLat | undefined {
  if (!loc || typeof loc.latitudeE7 !== 'number' || typeof loc.longitudeE7 !== 'number') return undefined
  return [loc.longitudeE7 / 1e7, loc.latitudeE7 / 1e7]
}

const time = (s: unknown): number => (typeof s === 'string' || typeof s === 'number' ? new Date(s).getTime() : NaN)

export function activityToTransport(type: unknown): Transport | null {
  if (typeof type !== 'string') return null
  const t = type.toUpperCase().replace(/[\s-]+/g, '_')
  if (t.includes('FLY')) return 'plane'
  if (t.includes('TRAIN') || t.includes('SUBWAY') || t.includes('TRAM') || t.includes('RAIL') || t.includes('METRO')) return 'train'
  if (t.includes('BUS')) return 'bus'
  if (t.includes('FERRY') || t.includes('BOAT') || t.includes('SAIL') || t.includes('KAYAK') || t.includes('ROWING')) return 'boat'
  if (t.includes('CYCL') || t.includes('BIK')) return 'bike'
  if (t.includes('WALK') || t.includes('RUN') || t.includes('FOOT') || t.includes('HIK')) return 'walk'
  if (t.includes('VEHICLE') || t.includes('CAR') || t.includes('DRIV') || t.includes('TAXI') || t.includes('MOTOR')) return 'car'
  return null
}

type Obj = Record<string, unknown>
const obj = (x: unknown): Obj | undefined => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Obj) : undefined)

/** Segmentos do Android e do iPhone (mesma ideia, nomes um pouco diferentes). */
function fromSegments(segments: unknown[], format: 'android' | 'ios'): TimelineData {
  const visits: Visit[] = []
  const moves: Move[] = []
  for (const raw of segments) {
    const seg = obj(raw)
    if (!seg) continue
    const start = time(seg.startTime)
    const end = time(seg.endTime)
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue
    const visit = obj(seg.visit)
    if (visit) {
      // Só o lugar principal (hierarchyLevel 0) para não contar duas vezes.
      if (visit.hierarchyLevel !== undefined && Number(visit.hierarchyLevel) !== 0) continue
      const cand = obj(visit.topCandidate)
      const loc = cand?.placeLocation
      const coord = parseLatLng(obj(loc)?.latLng ?? loc)
      if (coord) visits.push({ start, end, coord })
      continue
    }
    const act = obj(seg.activity)
    if (act) {
      const from = parseLatLng(obj(act.start)?.latLng ?? act.start)
      const to = parseLatLng(obj(act.end)?.latLng ?? act.end)
      moves.push({
        start,
        end,
        from,
        to,
        transport: activityToTransport(obj(act.topCandidate)?.type),
        meters: Number(act.distanceMeters) || undefined,
      })
    }
  }
  return { format, visits, moves }
}

function fromTimelineObjects(objects: unknown[]): TimelineData {
  const visits: Visit[] = []
  const moves: Move[] = []
  for (const raw of objects) {
    const o = obj(raw)
    if (!o) continue
    const pv = obj(o.placeVisit)
    if (pv) {
      const loc = obj(pv.location) as { latitudeE7?: number; longitudeE7?: number; name?: string } | undefined
      const dur = obj(pv.duration)
      const coord = e7(loc)
      const start = time(dur?.startTimestamp ?? dur?.startTimestampMs)
      const end = time(dur?.endTimestamp ?? dur?.endTimestampMs)
      if (coord && Number.isFinite(start) && Number.isFinite(end)) visits.push({ start, end, coord, name: loc?.name })
      continue
    }
    const as = obj(o.activitySegment)
    if (as) {
      const dur = obj(as.duration)
      const start = time(dur?.startTimestamp ?? dur?.startTimestampMs)
      const end = time(dur?.endTimestamp ?? dur?.endTimestampMs)
      if (!Number.isFinite(start) || !Number.isFinite(end)) continue
      moves.push({
        start,
        end,
        from: e7(obj(as.startLocation) as never),
        to: e7(obj(as.endLocation) as never),
        transport: activityToTransport(as.activityType),
        meters: Number(as.distance) || undefined,
      })
    }
  }
  return { format: 'takeout', visits, moves }
}

/** Reconhece o formato pelo conteúdo, não pelo nome do arquivo. */
export function parseTimelineJson(data: unknown): TimelineData {
  if (Array.isArray(data)) {
    if (data.some((x) => obj(x)?.visit || obj(x)?.activity || obj(x)?.timelinePath)) return fromSegments(data, 'ios')
    throw new TimelineFormatError('empty or unknown list')
  }
  const o = obj(data)
  if (!o) throw new TimelineFormatError('not a JSON object')
  if (Array.isArray(o.semanticSegments)) return fromSegments(o.semanticSegments, 'android')
  if (Array.isArray(o.timelineObjects)) return fromTimelineObjects(o.timelineObjects)
  if (Array.isArray(o.locations)) throw new TimelineFormatError('Records.json (raw GPS points) is not supported yet')
  throw new TimelineFormatError('no Timeline data found')
}

export function mergeTimelines(parts: TimelineData[]): TimelineData {
  const visits = parts.flatMap((p) => p.visits).sort((a, b) => a.start - b.start)
  const moves = parts.flatMap((p) => p.moves).sort((a, b) => a.start - b.start)
  return { format: parts[0]?.format ?? 'takeout', visits, moves }
}

/** Lê um .json ou um .zip do Takeout (vários arquivos mensais). */
/** Limites para um arquivo adulterado (ou uma "bomba zip") não travar o aparelho. */
export const MAX_TIMELINE_BYTES = 600 * 1024 * 1024
const MAX_ZIP_ENTRIES = 3000

export async function readTimelineFile(file: File): Promise<TimelineData> {
  if (file.size > MAX_TIMELINE_BYTES) throw new TimelineFormatError('file too large')
  const isZip = /\.zip$/i.test(file.name) || file.type.includes('zip')
  if (!isZip) return parseTimelineJson(JSON.parse(await file.text()))
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(file)
  const parts: TimelineData[] = []
  let lastError: unknown
  const entries = Object.values(zip.files)
    .filter((f) => !f.dir && /\.json$/i.test(f.name) && !/Records\.json$/i.test(f.name))
    .slice(0, MAX_ZIP_ENTRIES)
  let total = 0
  for (const entry of entries) {
    try {
      const text = await entry.async('string')
      total += text.length
      if (total > MAX_TIMELINE_BYTES) {
        lastError = new TimelineFormatError('zip too large')
        break
      }
      parts.push(parseTimelineJson(JSON.parse(text)))
    } catch (e) {
      lastError = e
    }
  }
  if (!parts.length) throw lastError instanceof Error ? lastError : new TimelineFormatError('no Timeline files in the zip')
  return mergeTimelines(parts)
}
