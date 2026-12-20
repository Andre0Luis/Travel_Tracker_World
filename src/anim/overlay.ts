import type { LngLat } from '../model/types'
import type { FrameState } from './frame'
import type { SpriteSet } from './sprites'
import type { Timeline } from './timeline'

export const INK = '#14213D'
export const SUN = '#FFC145'
export const OCEAN = '#0E7C86'
export const SAND = '#FBF8F3'

export interface MediaSource {
  el: HTMLImageElement | HTMLVideoElement
  w: number
  h: number
}

export interface OverlayEnv {
  w: number
  h: number
  project: (ll: LngLat) => { x: number; y: number }
  sprites: SpriteSet
  watermark?: HTMLImageElement
  media: Map<number, MediaSource>
  routeColor: string
  dark: boolean
  locale: string
}

const CAL_D = [
  'M16 2v3',
  'M17 15.5v1.7l1 .625',
  'M21 8.936V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.935',
  'M3 9h9.873',
  'M8 2v3',
]
let calPaths: Path2D[] | null = null

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

export function formatDate(iso: string | undefined, locale: string): string | undefined {
  if (!iso) return undefined
  const d = new Date(iso.length <= 10 ? iso + 'T12:00:00' : iso)
  if (Number.isNaN(d.getTime())) return undefined
  return new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', year: 'numeric' })
    .format(d)
    .replace(/\./g, '')
    .replace(/ de /g, ' ')
    .toUpperCase()
}

function drawDateBadge(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number) {
  ctx.save()
  ctx.font = `700 ${size}px Sora, sans-serif`
  const tw = ctx.measureText(text).width
  const h = size * 2.2
  const w = tw + h * 1.45
  roundRect(ctx, x, y, w, h, h / 2)
  ctx.fillStyle = SUN
  ctx.fill()
  ctx.save()
  const s = (h * 0.56) / 24
  ctx.translate(x + h * 0.34, y + h * 0.22)
  ctx.scale(s, s)
  ctx.strokeStyle = INK
  ctx.lineWidth = 2.2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const p of (calPaths ??= CAL_D.map((d) => new Path2D(d)))) ctx.stroke(p)
  ctx.beginPath()
  ctx.arc(17, 17, 5, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
  ctx.fillStyle = INK
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + h * 1.05, y + h / 2 + size * 0.04)
  ctx.restore()
  return { w, h }
}

function drawRoute(ctx: CanvasRenderingContext2D, tl: Timeline, st: FrameState, env: OverlayEnv, unit: number) {
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const leg of tl.legs) {
    const pts = leg.line.pts.map(env.project)
    const p = st.legProgress[leg.index]
    // Trecho que falta: tracejado discreto.
    ctx.setLineDash([unit * 1.6, unit * 1.6])
    ctx.lineWidth = unit * 0.9
    ctx.strokeStyle = env.routeColor
    ctx.globalAlpha = 0.45
    ctx.beginPath()
    pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)))
    ctx.stroke()
    if (p <= 0) continue
    // Trecho percorrido: linha cheia com contorno.
    const target = p * leg.line.length
    const done: { x: number; y: number }[] = [pts[0]]
    for (let i = 1; i < pts.length; i++) {
      if (leg.line.cum[i] <= target) done.push(pts[i])
      else {
        const seg = leg.line.cum[i] - leg.line.cum[i - 1]
        const u = seg > 0 ? (target - leg.line.cum[i - 1]) / seg : 0
        done.push({ x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * u, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * u })
        break
      }
    }
    ctx.setLineDash([])
    ctx.globalAlpha = 1
    for (const [color, width] of [
      [env.dark ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.95)', unit * 1.9],
      [env.routeColor, unit * 1.05],
    ] as const) {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.beginPath()
      done.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)))
      ctx.stroke()
    }
  }
  ctx.restore()
}

function drawPins(ctx: CanvasRenderingContext2D, tl: Timeline, st: FrameState, env: OverlayEnv, unit: number) {
  ctx.save()
  for (let i = 0; i < st.reached; i++) {
    const s = tl.stops[i]
    const q = env.project(s.coord)
    const pop = Math.min(1, (st.t - s.holdStart) / 0.3)
    const r = unit * 1.3 * (0.6 + 0.4 * Math.max(0, pop))
    ctx.beginPath()
    ctx.arc(q.x, q.y, r + unit * 0.45, 0, Math.PI * 2)
    ctx.fillStyle = '#FFFFFF'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(q.x, q.y, r, 0, Math.PI * 2)
    ctx.fillStyle = OCEAN
    ctx.fill()
    // Nome pequeno das paradas já visitadas (some quando a parada está em destaque).
    if (st.focus?.index === i && st.focus.alpha > 0.05) continue
    ctx.font = `600 ${unit * 2.9}px Inter, sans-serif`
    const tw = ctx.measureText(s.stop.name).width
    const px = q.x + r + unit * 1.2
    const py = q.y - unit * 1.6
    ctx.globalAlpha = 0.92
    roundRect(ctx, px - unit * 1, py - unit * 0.5, tw + unit * 2, unit * 4.2, unit * 2.1)
    ctx.fillStyle = env.dark ? 'rgba(20,33,61,0.85)' : 'rgba(255,255,255,0.9)'
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.fillStyle = env.dark ? SAND : INK
    ctx.textBaseline = 'middle'
    ctx.fillText(s.stop.name, px, py + unit * 1.65)
  }
  ctx.restore()
}

/** Escolhe uma das 4 diagonais a partir da direção na tela. */
export function pickDiagonal(dx: number, dy: number): { view: 'front' | 'back'; mirror: boolean } {
  // Tela: y cresce para baixo. Frente olha para sudoeste, trás para nordeste.
  if (dy >= 0) return { view: 'front', mirror: dx > 0 }
  return { view: 'back', mirror: dx < 0 }
}

function drawVehicle(ctx: CanvasRenderingContext2D, st: FrameState, env: OverlayEnv, unit: number) {
  const v = st.vehicle
  if (!v) return
  const set = env.sprites[v.transport]
  const pos = env.project(v.coord)
  const a = env.project(v.behind)
  const b = env.project(v.ahead)
  const { view, mirror: mirrorRaw } = pickDiagonal(b.x - a.x, b.y - a.y)
  let frames = view === 'front' ? set?.front : set?.back
  let mirror = mirrorRaw
  if (!frames?.length && set) {
    // Sem a vista pedida (trem de trás): usa a outra mantendo o lado horizontal certo.
    frames = view === 'front' ? set.back : set.front
    mirror = !mirrorRaw
  }
  const size = unit * (v.transport === 'plane' ? 24 : v.transport === 'walk' || v.transport === 'bike' ? 17 : 21)
  const lift = v.altitude * unit * 7
  const scale = 1 + v.altitude * 0.28
  const t = st.t

  // Sombra: no chão, se afasta e clareia quando o avião sobe.
  ctx.save()
  const sx = pos.x + v.altitude * unit * 3
  const sy = pos.y + size * 0.12 + v.altitude * unit * 4.5
  const sw = size * (0.32 - v.altitude * 0.08)
  ctx.globalAlpha = 0.24 - v.altitude * 0.1
  ctx.fillStyle = '#0b1328'
  ctx.filter = `blur(${(unit * (0.6 + v.altitude * 1.6)).toFixed(2)}px)`
  ctx.beginPath()
  ctx.ellipse(sx, sy, sw, sw * 0.38, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  if (!frames?.length) {
    // Sem imagem: um ponto da cor da rota mantém a animação de pé.
    ctx.beginPath()
    ctx.arc(pos.x, pos.y - lift, unit * 2.2, 0, Math.PI * 2)
    ctx.fillStyle = env.routeColor
    ctx.fill()
    return
  }

  const fps = v.transport === 'walk' ? 6 : v.transport === 'plane' ? 14 : 9
  const img = frames[Math.floor(t * fps) % frames.length]
  let bob = 0
  let rot = 0
  switch (v.transport) {
    case 'boat':
      bob = Math.sin(t * 3.2) * unit * 0.35
      rot = Math.sin(t * 2.1) * 0.05
      break
    case 'plane':
      bob = Math.sin(t * 2.4) * unit * 0.25 * (0.4 + v.altitude)
      rot = Math.sin(t * 1.7) * 0.025
      break
    case 'walk':
      bob = -Math.abs(Math.sin(t * Math.PI * 3)) * unit * 0.4
      break
    case 'bike':
      bob = Math.sin(t * 9) * unit * 0.12
      break
    default:
      bob = Math.sin(t * 14) * unit * 0.12
  }
  ctx.save()
  ctx.translate(pos.x, pos.y - lift + bob)
  ctx.rotate(rot)
  ctx.scale((mirror ? -1 : 1) * scale, scale)
  // Âncora: base do veículo (~80% da altura da imagem) no ponto da rota.
  ctx.drawImage(img, -size / 2, -size * 0.8, size, size)
  ctx.restore()
}

function drawFocus(ctx: CanvasRenderingContext2D, tl: Timeline, st: FrameState, env: OverlayEnv, unit: number) {
  const f = st.focus
  if (!f || f.alpha <= 0) return
  const s = tl.stops[f.index]
  const media = env.media.get(f.index)
  const { w, h } = env
  ctx.save()
  ctx.globalAlpha = f.alpha
  const pop = 0.92 + 0.08 * f.alpha

  let cardBottom = h * 0.14
  if (media) {
    const square = w / h > 0.8
    const cw = square ? w * 0.48 : w * 0.66
    const ch = cw * 1.25
    const cx = w / 2
    const cy = square ? h * 0.42 : h * 0.4
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(pop, pop)
    ctx.rotate(-0.03)
    ctx.shadowColor = 'rgba(11,19,40,0.35)'
    ctx.shadowBlur = unit * 4
    ctx.shadowOffsetY = unit * 1.2
    roundRect(ctx, -cw / 2 - unit, -ch / 2 - unit, cw + unit * 2, ch + unit * 2, unit * 2.4)
    ctx.fillStyle = '#FFFFFF'
    ctx.fill()
    ctx.shadowColor = 'transparent'
    roundRect(ctx, -cw / 2, -ch / 2, cw, ch, unit * 1.6)
    ctx.clip()
    // Preenche o cartão sem distorcer (cover).
    const k = Math.max(cw / media.w, ch / media.h)
    const dw = media.w * k
    const dh = media.h * k
    try {
      ctx.drawImage(media.el, -dw / 2, -dh / 2, dw, dh)
    } catch {
      ctx.fillStyle = SAND
      ctx.fillRect(-cw / 2, -ch / 2, cw, ch)
    }
    ctx.restore()
    const date = formatDate(s.stop.media?.takenAt ?? s.stop.date, env.locale)
    if (date) drawDateBadge(ctx, date, cx - cw / 2 + unit * 1.5, cy + ch / 2 - unit * 6.2, unit * 1.9)
    cardBottom = cy + ch / 2 + unit * 2
  }

  // Nome da cidade.
  ctx.save()
  ctx.font = `800 ${unit * 4.6}px Sora, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const name = s.stop.name
  const nameY = media ? cardBottom + unit * 5 : h * 0.2
  const tw = Math.min(ctx.measureText(name).width, w * 0.86)
  ctx.translate(w / 2, nameY)
  ctx.scale(pop, pop)
  roundRect(ctx, -tw / 2 - unit * 3, -unit * 4.2, tw + unit * 6, unit * 8.4, unit * 4.2)
  ctx.fillStyle = INK
  ctx.fill()
  ctx.fillStyle = '#FFFFFF'
  ctx.fillText(name, 0, unit * 0.2, w * 0.86)
  ctx.restore()

  const sub = media ? undefined : formatDate(s.stop.date, env.locale)
  if (sub) {
    ctx.font = `700 ${unit * 1.9}px Sora, sans-serif`
    const bw = ctx.measureText(sub).width + unit * 1.9 * 2.2 * 1.45
    drawDateBadge(ctx, sub, w / 2 - bw / 2, nameY + unit * 5.4, unit * 1.9)
  }
  ctx.restore()
}

function drawTitle(ctx: CanvasRenderingContext2D, tl: Timeline, st: FrameState, env: OverlayEnv, unit: number) {
  if (st.titleAlpha <= 0 || !tl.title) return
  ctx.save()
  ctx.globalAlpha = st.titleAlpha
  const g = ctx.createLinearGradient(0, 0, 0, env.h * 0.22)
  g.addColorStop(0, 'rgba(20,33,61,0.55)')
  g.addColorStop(1, 'rgba(20,33,61,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, env.w, env.h * 0.22)
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `800 ${unit * 4.4}px Sora, sans-serif`
  ctx.shadowColor = 'rgba(0,0,0,0.25)'
  ctx.shadowBlur = unit
  ctx.fillText(tl.title, env.w / 2, env.h * 0.075, env.w * 0.9)
  ctx.restore()
}

function drawWatermark(ctx: CanvasRenderingContext2D, env: OverlayEnv, unit: number) {
  const img = env.watermark
  if (!img) return
  const ww = Math.min(env.w * 0.36, unit * 30)
  const wh = (ww * img.naturalHeight) / img.naturalWidth
  ctx.save()
  ctx.globalAlpha = 0.85
  ctx.drawImage(img, env.w - ww - unit * 2.4, env.h - wh - unit * 2.4, ww, wh)
  ctx.restore()
}

/** Desenha tudo que fica por cima do mapa. Usado pela prévia e pela exportação. */
export function drawOverlay(ctx: CanvasRenderingContext2D, tl: Timeline, st: FrameState, env: OverlayEnv) {
  // Unidade relativa ao lado menor: o mesmo desenho em qualquer resolução.
  const unit = Math.min(env.w, env.h) / 100
  drawRoute(ctx, tl, st, env, unit)
  drawPins(ctx, tl, st, env, unit)
  drawVehicle(ctx, st, env, unit)
  drawFocus(ctx, tl, st, env, unit)
  drawTitle(ctx, tl, st, env, unit)
  drawWatermark(ctx, env, unit)
}
