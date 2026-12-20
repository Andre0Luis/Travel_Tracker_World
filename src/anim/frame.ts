import { pointAt } from '../geo/geo'
import type { LngLat, Transport } from '../model/types'
import { END_CARD_AT, END_CARD_LEN, type Timeline } from './timeline'

export interface Camera {
  center: LngLat
  zoom: number
  /** Inclinação em graus (0 = de cima). */
  pitch?: number
  bearing?: number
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
    /** 0..1: o veículo surge na partida e some na chegada. */
    pop: number
    /** Pontos atrás do veículo (do mais perto ao mais longe), para rastro e poeira. */
    trail: LngLat[]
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
  /** Km percorridos até agora (odômetro). */
  km: number
  /** Opacidade do resumo final. */
  summaryAlpha: number
  /** 0..1: animação da marca no fim do vídeo (logo, nome e Every Second Counts). */
  endCard: number
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
export const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)
const easeOut = (x: number) => 1 - (1 - x) ** 3
/**
 * Movimento do veículo: acelera no primeiro quinto, anda em velocidade constante
 * e freia no último quinto. O pico fica só 25% acima da média (no easeInOut cúbico era 3x),
 * então trechos curtos não dão aquele "tranco".
 */
export function cruise(x: number, a = 0.2): number {
  const v = 1 / (1 - a)
  if (x <= 0) return 0
  if (x >= 1) return 1
  if (x < a) return (0.5 * v * x * x) / a
  if (x > 1 - a) return 1 - (0.5 * v * (1 - x) * (1 - x)) / a
  return v * (x - a / 2)
}
const lerp = (a: number, b: number, u: number) => a + (b - a) * u
const lerpLL = (a: LngLat, b: LngLat, u: number): LngLat => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)]

/** Decolagem rápida, cruzeiro e pouso (em vez de um arco contínuo). */
export function flightAltitude(p: number): number {
  const climb = 0.22
  if (p < climb) return easeInOut(p / climb)
  if (p > 1 - climb) return easeInOut((1 - p) / climb)
  return 1
}

/** Direção estável (janela maior em estradas sinuosas) e pontos do rastro. */
function vehicleExtras(line: Parameters<typeof pointAt>[0], transport: Transport, p: number) {
  const winding = line.pts.length > 80
  const back = winding ? 0.03 : 0.015
  const fwd = winding ? 0.05 : 0.03
  const trailLen = transport === 'plane' ? 0.1 : transport === 'boat' ? 0.04 : 0.025
  const trail: LngLat[] = []
  for (let k = 1; k <= 8; k++) trail.push(pointAt(line, Math.max(0, p - (trailLen * k) / 8)))
  return {
    behind: pointAt(line, Math.max(0, p - back)),
    ahead: pointAt(line, Math.min(1, p + fwd)),
    trail,
  }
}

/** Estado completo de um instante t. Função pura: a prévia e a exportação usam a mesma. */
export function frameAt(tl: Timeline, tRaw: number): FrameState {
  const t = Math.max(0, Math.min(tl.duration, tRaw))
  const legProgress = tl.legs.map((l) => (t >= l.end ? 1 : t <= l.start ? 0 : cruise((t - l.start) / (l.end - l.start))))
  let reached = 0
  tl.stops.forEach((s, i) => {
    if (t >= s.holdStart) reached = i + 1
  })

  const first = tl.stops[0]
  if (!first) return { t, camera: { center: [0, 20], zoom: 1.2 }, legProgress, reached: 0, titleAlpha: 1, km: 0, summaryAlpha: 0, endCard: 0 }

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
      ...vehicleExtras(legNow.line, legNow.transport, p),
      progress: p,
      altitude: legNow.transport === 'plane' ? flightAltitude(p) : 0,
      pop: clamp01(Math.min(p, 1 - p) / 0.035),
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
    if (tl.relief && s.stop.kind === 'mountain' && idx >= 0) {
      // Montanha: a câmera se inclina, chega mais perto e gira devagar em volta do pico.
      const len = s.holdEnd - s.holdStart
      const local = t - s.holdStart
      const k = Math.min(easeInOut(clamp01(local / 0.9)), easeInOut(clamp01((len - local) / 0.7)))
      const orbit = len > 0 ? local / len - 0.5 : 0
      // Com mais zoom a câmera chega mais perto do pico e dá uma volta maior.
      const lv = tl.zoomLevel ?? 0
      const turn = [24, 50, 80][lv] ?? 24
      camera = {
        center: s.coord,
        zoom: Math.min(13 + lv * 0.75, s.zoom + (2.2 + lv * 0.6) * k),
        pitch: (58 + lv * 4) * k,
        bearing: orbit * turn * k,
      }
    }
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
  const km = tl.legs.reduce((a, l, i) => a + l.pathKm * legProgress[i], 0)
  const summaryAlpha = t >= tl.outroStart ? easeOut(clamp01((t - tl.outroStart - 0.9) / 0.6)) : 0
  const endCard = t >= tl.outroStart + END_CARD_AT ? clamp01((t - tl.outroStart - END_CARD_AT) / END_CARD_LEN) : 0
  return { t, camera, legProgress, vehicle, reached, focus, titleAlpha: Math.max(titleIn, titleOut), km, summaryAlpha, endCard }
}
