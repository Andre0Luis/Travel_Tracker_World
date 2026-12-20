import { boundsOf, centerOf, distanceKm, fitZoom, legPath, polyline, unwrap, type Bounds, type Polyline } from '../geo/geo'
import type { LngLat, Stop, Transport, Trip } from '../model/types'

export interface Viewport {
  /** Tamanho lógico (pixels CSS) da área do vídeo. */
  w: number
  h: number
}

export interface TimelineStop {
  stop: Stop
  coord: LngLat
  /** Zoom da câmera parada nesta cidade. */
  zoom: number
  holdStart: number
  holdEnd: number
  /** Duração do vídeo da mídia, se houver. */
  mediaDuration?: number
}

export interface TimelineLeg {
  index: number
  transport: Transport
  line: Polyline
  bounds: Bounds
  /** Zoom em que o trecho inteiro cabe na tela. */
  fitZoom: number
  start: number
  end: number
  km: number
}

export interface Timeline {
  title: string
  stops: TimelineStop[]
  legs: TimelineLeg[]
  overview: { center: LngLat; zoom: number }
  outroStart: number
  duration: number
}

export const MAX_DURATION = 60
const INTRO = 1.4
const HOLD = 1.5
const HOLD_PHOTO = 2.8
const OUTRO = 2.8
export const MEDIA_MAX = 10

export function travelSeconds(km: number): number {
  return 1.5 + 1.25 * Math.log10(1 + km / 10)
}

export function buildTimeline(trip: Trip, vp: Viewport): Timeline {
  const speed = trip.style.speed || 1
  // Longitudes contínuas ao longo da viagem inteira.
  const coords = unwrap(trip.stops.map((s) => s.coord))

  const legs: TimelineLeg[] = []
  for (let i = 0; i < coords.length - 1; i++) {
    const transport = trip.legs[i]?.transport ?? 'plane'
    const line = polyline(legPath(coords[i], coords[i + 1], transport))
    const bounds = boundsOf(line.pts)
    legs.push({
      index: i,
      transport,
      line,
      bounds,
      fitZoom: fitZoom(bounds, vp.w, vp.h, 0.18, 12),
      start: 0,
      end: 0,
      km: distanceKm(trip.stops[i].coord, trip.stops[i + 1].coord),
    })
  }

  const stopZoom = (i: number) => {
    const adj = [legs[i - 1], legs[i]].filter(Boolean).map((l) => l.fitZoom)
    const base = adj.length ? Math.min(...adj) : 8
    return Math.min(11, base + 0.8)
  }

  // Durações brutas, depois escaladas pela velocidade e pelo limite de 60 s.
  const holdOf = (s: Stop) =>
    s.media?.kind === 'video' ? Math.min(MEDIA_MAX, s.media.duration ?? 4) + 0.6 : s.media ? HOLD_PHOTO : HOLD
  const travel = legs.map((l) => travelSeconds(l.km) / speed)
  const holds = trip.stops.map((s, i) => (i === 0 ? Math.max(INTRO / speed, s.media ? holdOf(s) : 0) : holdOf(s) / Math.sqrt(speed)))
  const fixed = OUTRO
  const raw = travel.reduce((a, b) => a + b, 0) + holds.reduce((a, b) => a + b, 0) + fixed
  const k = raw > MAX_DURATION ? (MAX_DURATION - fixed) / (raw - fixed) : 1

  let t = 0
  const stops: TimelineStop[] = []
  for (let i = 0; i < trip.stops.length; i++) {
    if (i > 0) {
      const leg = legs[i - 1]
      leg.start = t
      t += travel[i - 1] * k
      leg.end = t
    }
    const s = trip.stops[i]
    const holdStart = t
    t += holds[i] * k
    stops.push({
      stop: s,
      coord: coords[i],
      zoom: stopZoom(i),
      holdStart,
      holdEnd: t,
      mediaDuration: s.media?.kind === 'video' ? Math.min(MEDIA_MAX, s.media.duration ?? 4) : undefined,
    })
  }

  const all = legs.length ? legs.flatMap((l) => l.line.pts) : coords
  const ob = boundsOf(all.length ? all : [[0, 0]])
  const overview = {
    center: centerOf(ob),
    zoom: legs.length ? fitZoom(ob, vp.w, vp.h, 0.16, 9) : 6,
  }
  const outroStart = t
  return { title: trip.title, stops, legs, overview, outroStart, duration: t + OUTRO }
}
