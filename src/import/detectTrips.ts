import { distanceKm } from '../geo/geo'
import type { LngLat, Transport } from '../model/types'
import type { Move, TimelineData, Visit } from './googleTimeline'

export const AWAY_KM = 80
export const SAME_PLACE_KM = 30
const MIN_VISIT_MS = 30 * 60 * 1000

export interface PlaceCluster {
  coord: LngLat
  /** Tempo total passado ali (ms). */
  dwell: number
  name?: string
}

export interface DetectedStop {
  coord: LngLat
  start: number
  end: number
  /** Nome vindo do arquivo (Takeout), antes da busca do nome da cidade. */
  hint?: string
  isHome?: boolean
}

export interface DetectedTrip {
  stops: DetectedStop[]
  /** legs[i] liga stops[i] a stops[i + 1]. */
  legs: Transport[]
  start: number
  end: number
}

/** Agrupa lugares a menos de 30 km e soma o tempo em cada um. */
export function clusterPlaces(visits: Visit[]): PlaceCluster[] {
  const clusters: PlaceCluster[] = []
  for (const v of visits) {
    const dwell = Math.max(0, v.end - v.start)
    const c = clusters.find((k) => distanceKm(k.coord, v.coord) < SAME_PLACE_KM)
    if (c) c.dwell += dwell
    else clusters.push({ coord: v.coord, dwell, name: v.name })
  }
  return clusters.sort((a, b) => b.dwell - a.dwell)
}

/** Transporte do trecho: voo vence o táxi até o aeroporto; senão, o deslocamento mais longo. */
export function legTransport(moves: Move[], from: number, to: number, km: number): Transport {
  const inside = moves.filter((m) => m.end > from - 60_000 && m.start < to + 60_000 && m.transport)
  if (inside.some((m) => m.transport === 'plane')) return 'plane'
  let best: Move | undefined
  for (const m of inside) {
    const d = m.meters ?? (m.from && m.to ? distanceKm(m.from, m.to) * 1000 : 0)
    const bd = best ? (best.meters ?? (best.from && best.to ? distanceKm(best.from, best.to) * 1000 : 0)) : -1
    if (d > bd) best = m
  }
  if (best?.transport && !(best.transport === 'walk' && km > 20)) return best.transport
  return km > 700 ? 'plane' : 'car'
}

export function detectTrips(data: TimelineData, home: LngLat, awayKm = AWAY_KM): DetectedTrip[] {
  const visits = data.visits.filter((v) => v.end - v.start >= MIN_VISIT_MS).sort((a, b) => a.start - b.start)
  const trips: DetectedTrip[] = []
  let current: DetectedStop[] | null = null
  let departure: number | null = null
  let lastHomeEnd: number | null = null

  const close = (returnAt: number | null) => {
    if (!current?.length) return
    const homeStart: DetectedStop = { coord: home, start: departure ?? current[0].start, end: departure ?? current[0].start, isHome: true }
    const stops = [homeStart, ...current]
    if (returnAt !== null) stops.push({ coord: home, start: returnAt, end: returnAt, isHome: true })
    const legs: Transport[] = []
    for (let i = 0; i < stops.length - 1; i++) {
      const km = distanceKm(stops[i].coord, stops[i + 1].coord)
      legs.push(legTransport(data.moves, stops[i].end, stops[i + 1].start, km))
    }
    trips.push({ stops, legs, start: stops[0].start, end: stops[stops.length - 1].end })
    current = null
  }

  for (const v of visits) {
    const away = distanceKm(v.coord, home) > awayKm
    if (!away) {
      if (current) close(v.start)
      lastHomeEnd = v.end
      continue
    }
    if (!current) {
      current = []
      departure = lastHomeEnd
    }
    const prev = current[current.length - 1]
    if (prev && distanceKm(prev.coord, v.coord) < SAME_PLACE_KM) {
      prev.end = Math.max(prev.end, v.end)
      prev.hint ??= v.name
    } else {
      current.push({ coord: v.coord, start: v.start, end: v.end, hint: v.name })
    }
  }
  close(null)
  return trips
}

/** Junta duas viagens seguidas (tira a volta para casa entre elas). */
export function mergeTrips(a: DetectedTrip, b: DetectedTrip, moves: Move[]): DetectedTrip {
  const left = a.stops[a.stops.length - 1]?.isHome ? a.stops.slice(0, -1) : a.stops
  const right = b.stops[0]?.isHome ? b.stops.slice(1) : b.stops
  const stops = [...left, ...right]
  const legs: Transport[] = []
  for (let i = 0; i < stops.length - 1; i++)
    legs.push(legTransport(moves, stops[i].end, stops[i + 1].start, distanceKm(stops[i].coord, stops[i + 1].coord)))
  return { stops, legs, start: stops[0].start, end: stops[stops.length - 1].end }
}

/** Divide depois da parada i: a primeira parte termina nela, a segunda começa nela. */
export function splitTrip(t: DetectedTrip, i: number): [DetectedTrip, DetectedTrip] {
  const a = { stops: t.stops.slice(0, i + 1), legs: t.legs.slice(0, i), start: t.start, end: t.stops[i].end }
  const b = { stops: t.stops.slice(i), legs: t.legs.slice(i), start: t.stops[i].start, end: t.end }
  return [a, b]
}
