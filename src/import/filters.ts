import { distanceKm } from '../geo/geo'
import type { LngLat } from '../model/types'
import type { DetectedTrip } from './detectTrips'

export type TransportFilter = 'any' | 'plane' | 'ground'

export interface TripFilters {
  /** Anos marcados. Vazio = todos. */
  years: number[]
  minDays: number
  transport: TransportFilter
  minStops: number
}

export const DEFAULT_FILTERS: TripFilters = { years: [], minDays: 0, transport: 'any', minStops: 1 }

export const AWAY_OPTIONS = [50, 80, 200, 500, 1000]
export const DAYS_OPTIONS = [0, 1, 3, 7]

export const yearOf = (t: DetectedTrip) => new Date(t.start).getFullYear()
export const daysOf = (t: DetectedTrip) => (t.end - t.start) / 86_400_000
export const awayStops = (t: DetectedTrip) => t.stops.filter((s) => !s.isHome).length

/** Anos que aparecem nas viagens, do mais novo para o mais antigo, com quantas viagens cada. */
export function yearsIn(trips: DetectedTrip[]): { year: number; n: number }[] {
  const m = new Map<number, number>()
  for (const t of trips) m.set(yearOf(t), (m.get(yearOf(t)) ?? 0) + 1)
  return [...m].map(([year, n]) => ({ year, n })).sort((a, b) => b.year - a.year)
}

export function passes(t: DetectedTrip, f: TripFilters): boolean {
  if (f.years.length && !f.years.includes(yearOf(t))) return false
  if (daysOf(t) < f.minDays) return false
  if (awayStops(t) < f.minStops) return false
  const plane = t.legs.includes('plane')
  if (f.transport === 'plane' && !plane) return false
  if (f.transport === 'ground' && plane) return false
  return true
}

/** Distância do ponto mais longe de casa, para ordenar e mostrar. */
export function farthestKm(t: DetectedTrip, home: LngLat): number {
  return t.stops.reduce((m, s) => Math.max(m, distanceKm(s.coord, home)), 0)
}
