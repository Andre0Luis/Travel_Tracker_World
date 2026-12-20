import { pointAt } from '../geo/geo'
import type { LngLat, Transport } from '../model/types'
import type { Timeline } from './timeline'

export interface Camera {
  center: LngLat
  zoom: number
}

export interface FrameState {
  t: number
  camera: Camera
  /** Fração percorrida de cada trecho (0..1). */
  legProgress: number[]
  vehicle?: {
    legIndex: number
    transport: Transport
    coord: LngLat
    /** Pontos um pouco antes e depois, para saber a direção na tela. */
    behind: LngLat
    ahead: LngLat
    progress: number
    /** 0 no chão, 1 no ponto mais alto (só avião). */
    altitude: number
  }
  /** Paradas já alcançadas (o pino aparece). */
  reached: number
  /** Parada em destaque (nome grande), com opacidade e tempo local. */
  focus?: {
    index: number
    alpha: number
    local: number
    holdLength: number
    /** Foto ou vídeo na tela agora: item da galeria, tempo dentro dele e opacidade. */
    slide?: { item: number; local: number; alpha: number; count: number }
  }
  /** Opacidade do título. */
  titleAlpha: number
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
export const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)
const easeOut = (x: number) => 1 - (1 - x) ** 3
const lerp = (a: number, b: number, u: number) => a + (b - a) * u
const lerpLL = (a: LngLat, b: LngLat, u: number): LngLat => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)]

/** Estado completo de um instante t. Função pura: a prévia e a exportação usam a mesma. */
export function frameAt(tl: Timeline, tRaw: number): FrameState {
  const t = Math.max(0, Math.min(tl.duration, tRaw))
  const legProgress = tl.legs.map((l) => (t >= l.end ? 1 : t <= l.start ? 0 : easeInOut((t - l.start) / (l.end - l.start))))
  let reached = 0
  tl.stops.forEach((s, i) => {
    if (t >= s.holdStart) reached = i + 1
  })

  const first = tl.stops[0]
  if (!first) return { t, camera: { center: [0, 20], zoom: 1.2 }, legProgress, reached: 0, titleAlpha: 1 }

  let camera: Camera = { center: first.coord, zoom: first.zoom }
  let vehicle: FrameState['vehicle']
  let focus: FrameState['focus']

  const legNow = tl.legs.find((l) => t > l.start && t < l.end)
  if (legNow) {
    const a = tl.stops[legNow.index]
    const b = tl.stops[legNow.index + 1]
    const p = legProgress[legNow.index]
    const coord = pointAt(legNow.line, p)
    const zMid = Math.min(lerp(a.zoom, b.zoom, 0.5), legNow.fitZoom)
    const dip = lerp(a.zoom, b.zoom, 0.5) - zMid
    const zoom = lerp(a.zoom, b.zoom, p) - dip * Math.sin(Math.PI * p)
    camera = { center: coord, zoom }
    vehicle = {
      legIndex: legNow.index,
      transport: legNow.transport,
      coord,
      behind: pointAt(legNow.line, Math.max(0, p - 0.015)),
      ahead: pointAt(legNow.line, Math.min(1, p + 0.03)),
      progress: p,
      altitude: legNow.transport === 'plane' ? Math.sin(Math.PI * p) : 0,
    }
  } else if (t >= tl.outroStart) {
    // Final: afasta até ver a rota inteira.
    const last = tl.stops[tl.stops.length - 1]
    const u = easeInOut(clamp01((t - tl.outroStart) / 1.8))
    camera = { center: lerpLL(last.coord, tl.overview.center, u), zoom: lerp(last.zoom, tl.overview.zoom, u) }
  } else {
    // Parado numa cidade.
    const idx = tl.stops.findIndex((s) => t >= s.holdStart && t <= s.holdEnd)
    const s = tl.stops[Math.max(0, idx)]
    camera = { center: s.coord, zoom: s.zoom }
  }

  // Destaque do nome e da mídia durante a parada.
  tl.stops.forEach((s, i) => {
    const len = s.holdEnd - s.holdStart
    if (t >= s.holdStart && t <= s.holdEnd + 0.35 && len > 0) {
      const local = t - s.holdStart
      const fadeIn = easeOut(clamp01(local / 0.35))
      const fadeOut = 1 - clamp01((t - s.holdEnd) / 0.35)
      let slide: NonNullable<FrameState['focus']>['slide']
      const sl = s.slides.find((x) => local >= x.start - 0.3 && local <= x.end + 0.12)
      if (sl) {
        const a = Math.min(clamp01((local - (sl.start - 0.3)) / 0.3), 1 - clamp01((local - sl.end) / 0.12))
        slide = { item: sl.item, local: Math.max(0, local - sl.start), alpha: a, count: s.slides.length }
      }
      focus = { index: i, alpha: Math.min(fadeIn, fadeOut), local, holdLength: len, slide }
    }
  })

  const titleIn = 1 - clamp01((t - 1.2) / 0.5)
  const titleOut = clamp01((t - tl.outroStart - 0.8) / 0.6)
  return { t, camera, legProgress, vehicle, reached, focus, titleAlpha: Math.max(titleIn, titleOut) }
}
