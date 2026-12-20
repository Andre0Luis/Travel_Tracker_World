import { boundsOf, centerOf, distanceKm, fitZoom, legPath, polyline, unwrap, type Bounds, type Polyline } from '../geo/geo'
import { galleryOf, type LngLat, type Stop, type Transport, type Trip } from '../model/types'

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
  /** Fotos e vídeos mostrados em sequência durante a parada (tempos relativos ao início dela). */
  slides: Slide[]
}

export interface Slide {
  item: number
  kind: 'photo' | 'video'
  start: number
  end: number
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
  /** Distância percorrida de verdade (estrada ou linha do trecho). */
  pathKm: number
}

export interface TripSummary {
  km: number
  places: number
  peaks: number
  countries: number
  highest?: { name: string; altitude: number }
}

/** País = último pedaço do "detalhe" da parada (ex.: "Paraná, Brasil"). */
export function countryOf(detail: string | undefined): string | undefined {
  const c = detail?.split(',').pop()?.trim()
  return c || undefined
}

export function summarize(trip: Trip): TripSummary {
  let km = 0
  for (let i = 0; i < trip.stops.length - 1; i++) {
    const l = trip.legs[i]
    km += !l?.straight && l?.route?.km ? l.route.km : distanceKm(trip.stops[i].coord, trip.stops[i + 1].coord)
  }
  const peaks = trip.stops.filter((s) => s.kind === 'mountain')
  const highest = peaks.filter((p) => p.altitude).sort((a, b) => (b.altitude ?? 0) - (a.altitude ?? 0))[0]
  return {
    km,
    places: new Set(trip.stops.map((s) => s.name)).size,
    peaks: new Set(peaks.map((s) => s.name)).size,
    countries: new Set(trip.stops.map((s) => countryOf(s.detail)).filter(Boolean)).size,
    highest: highest ? { name: highest.name, altitude: highest.altitude! } : undefined,
  }
}

export interface Timeline {
  title: string
  stops: TimelineStop[]
  legs: TimelineLeg[]
  overview: { center: LngLat; zoom: number }
  outroStart: number
  duration: number
  /** Relevo ligado (câmera 3D nas montanhas). */
  relief: boolean
  /** 0 normal, 1 perto, 2 bem perto. */
  zoomLevel: number
  summary: TripSummary
}

/** Até 90 s: roteiros longos não precisam acelerar os trechos (Reels e TikTok aceitam). */
export const MAX_DURATION = 90
const INTRO = 1.4
const HOLD = 1.5
/** Montanha com relevo: tempo para a câmera inclinar e mostrar o pico. */
const HOLD_PEAK = 3.2
const SLIDE_PHOTO = 2.4
const SLIDE_GAP = 0.15
/** Final: afasta e mostra o resumo, depois a marca se monta na tela. */
export const END_CARD_AT = 3.4
export const END_CARD_LEN = 2.8
/** Tempo com o cartão final já completo (logo, assinatura e link), para dar tempo de ler. */
export const END_CARD_HOLD = 1.8
const OUTRO = END_CARD_AT + END_CARD_LEN + END_CARD_HOLD
export const MEDIA_MAX = 10

/** Trechos curtos também ganham tempo suficiente para o veículo andar sem pressa. */
export const MIN_TRAVEL = 2.2
export function travelSeconds(km: number): number {
  return MIN_TRAVEL + 1.1 * Math.log10(1 + km / 10)
}

export function buildTimeline(trip: Trip, vp: Viewport): Timeline {
  const speed = trip.style.speed || 1
  // Longitudes contínuas ao longo da viagem inteira.
  const coords = unwrap(trip.stops.map((s) => s.coord))

  const legs: TimelineLeg[] = []
  for (let i = 0; i < coords.length - 1; i++) {
    const transport = trip.legs[i]?.transport ?? 'plane'
    const line = polyline(legPath(coords[i], coords[i + 1], transport, trip.legs[i]))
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
      pathKm: !trip.legs[i]?.straight && trip.legs[i]?.route?.km ? trip.legs[i].route!.km! : line.length,
    })
  }

  // Zoom de chegada: o do trecho mais curto ao lado (a cidade aparece de perto mesmo
  // depois de um voo longo; o voo afasta a câmera no meio do caminho).
  const zoomLevel = trip.style.zoom === 'closer' ? 2 : trip.style.zoom === 'close' ? 1 : 0
  const stopZoom = (i: number) => {
    const adj = [legs[i - 1], legs[i]].filter(Boolean).map((l) => l.fitZoom)
    const base = adj.length ? Math.max(...adj) : 8
    return Math.max(5, Math.min(10 + zoomLevel * 1.5, base + 0.8 + zoomLevel * 1.3))
  }

  // Cada parada mostra suas fotos e vídeos em sequência antes de partir.
  const slidesOf = (st: Stop): Slide[] => {
    let t = 0.35
    return galleryOf(st).map((m, item) => {
      const len = m.kind === 'video' ? Math.min(MEDIA_MAX, m.duration ?? 4) : SLIDE_PHOTO
      const slide: Slide = { item, kind: m.kind, start: t, end: t + len }
      t += len + SLIDE_GAP
      return slide
    })
  }
  const relief = trip.style.relief !== false
  const rawSlides = trip.stops.map(slidesOf)
  const holdOf = (i: number) => {
    const sl = rawSlides[i]
    const pause = trip.stops[i].pause
    // Legenda pede um pouco mais de tempo para dar para ler.
    const noteExtra = trip.stops[i].note ? 0.8 : 0
    if (sl.length) return sl[sl.length - 1].end + 0.45 + (pause === 'long' ? 1.5 : 0) + noteExtra * 0.5
    const k = pause === 'short' ? 0.5 : pause === 'long' ? 2 : 1
    // Mais zoom, mais tempo para a volta em torno do pico.
    if (relief && trip.stops[i].kind === 'mountain') return (HOLD_PEAK * k * (1 + 0.25 * zoomLevel)) / Math.sqrt(speed) + noteExtra
    return i === 0 ? (INTRO * k) / speed + noteExtra : (HOLD * k) / Math.sqrt(speed) + noteExtra
  }
  // Durações brutas, depois escaladas pela velocidade e pelo limite de 60 s.
  const raw = legs.map((l) => travelSeconds(l.km) / speed)
  const holds = trip.stops.map((_, i) => holdOf(i))
  // Acima de 60 s, encurta primeiro a parte longa dos trechos (os curtos quase não mudam,
  // para não acelerar demais) e depois as paradas, sem cortar fotos e vídeos.
  const budget = MAX_DURATION - OUTRO
  const floor = Math.min(MIN_TRAVEL / speed, 1.6)
  const holdSum = holds.reduce((a, b) => a + b, 0)
  const rawSum = raw.reduce((a, b) => a + b, 0)
  const floorSum = raw.reduce((a, r) => a + Math.min(r, floor), 0)
  const extraSum = rawSum - floorSum
  let ke = 1
  if (rawSum + holdSum > budget && extraSum > 0) ke = Math.max(0.15, Math.min(1, (budget - holdSum - floorSum) / extraSum))
  const travel = raw.map((r) => Math.min(r, floor) + Math.max(0, r - floor) * ke)
  const travelSum = travel.reduce((a, b) => a + b, 0)
  // Ainda passou? Divide o aperto entre trechos (até 60%) e paradas.
  let kt = 1
  if (travelSum + holdSum > budget) kt = Math.max(0.6, Math.min(1, (budget - holdSum) / travelSum))
  const kh = travelSum * kt + holdSum > budget && holdSum > 0 ? (budget - travelSum * kt) / holdSum : 1

  let t = 0
  const stops: TimelineStop[] = []
  for (let i = 0; i < trip.stops.length; i++) {
    if (i > 0) {
      const leg = legs[i - 1]
      leg.start = t
      t += travel[i - 1] * kt
      leg.end = t
    }
    const s = trip.stops[i]
    const holdStart = t
    t += holds[i] * kh
    stops.push({
      stop: s,
      coord: coords[i],
      zoom: stopZoom(i),
      holdStart,
      holdEnd: t,
      slides: rawSlides[i].map((sl) => ({ ...sl, start: sl.start * kh, end: sl.end * kh })),
    })
  }

  const all = legs.length ? legs.flatMap((l) => l.line.pts) : coords
  const ob = boundsOf(all.length ? all : [[0, 0]])
  const overview = {
    center: centerOf(ob),
    zoom: legs.length ? fitZoom(ob, vp.w, vp.h, 0.16, 9) : 6,
  }
  const outroStart = t
  return { title: trip.title, stops, legs, overview, outroStart, duration: t + OUTRO, relief, zoomLevel, summary: summarize(trip) }
}
