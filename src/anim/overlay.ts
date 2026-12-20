import { galleryOf, type LngLat } from '../model/types'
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
  media: Map<string, MediaSource>
  routeColor: string
  dark: boolean
  locale: string
  /** IA que montou o roteiro, mostrada no cartão final. */
  aiBy?: string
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
  ctx.font = `700 ${size}px 'Plus Jakarta Sans', sans-serif`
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
    if (s.stop.kind === 'mountain') drawMountainGlyph(ctx, q.x, q.y + r * 0.05, r * 0.62, '#FFFFFF')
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
  const pop = easeOutBack(v.pop)
  const scale = (1 + v.altitude * 0.28) * pop
  const t = st.t
  if (pop <= 0.01) return

  drawTrailFx(ctx, v, env, unit, lift, size)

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
  // Estica e achata (squash & stretch) para o veículo parecer de brinquedo e cheio de energia.
  let sqx = 1
  let sqy = 1
  /** Pulinho: 0 no chão, 1 no alto. */
  const hop = (period: number, phase = 0) => Math.abs(Math.sin(((t + phase) / period) * Math.PI))
  const squash = (h: number, amount: number) => {
    // Achata ao tocar o chão e estica no ar.
    const land = Math.max(0, 1 - h * 4)
    sqy = 1 - land * amount + h * amount * 0.5
    sqx = 1 + land * amount * 0.8 - h * amount * 0.3
  }
  switch (v.transport) {
    case 'boat': {
      // Ondas: sobe e desce com balanço forte e um pulinho de vez em quando.
      const h = hop(0.7)
      bob = -h * unit * 0.6 + Math.sin(t * 3.2) * unit * 0.3
      rot = Math.sin(t * 2.6) * 0.1
      squash(h, 0.06)
      break
    }
    case 'plane': {
      bob = Math.sin(t * 3) * unit * 0.5 * (0.4 + v.altitude) + Math.sin(t * 23) * unit * 0.05
      // Inclina nas curvas da tela (banking), além de um balanço brincalhão.
      const a1 = Math.atan2(pos.y - a.y, pos.x - a.x)
      const a2 = Math.atan2(b.y - pos.y, b.x - pos.x)
      let turn = a2 - a1
      if (turn > Math.PI) turn -= Math.PI * 2
      if (turn < -Math.PI) turn += Math.PI * 2
      rot = Math.max(-0.16, Math.min(0.16, turn * 1.5)) * (mirror ? -1 : 1) + Math.sin(t * 2.2) * 0.05
      break
    }
    case 'walk': {
      const h = hop(0.33)
      bob = -h * unit * 0.9
      rot = Math.sin(t * Math.PI * 3) * 0.08
      squash(h, 0.1)
      break
    }
    case 'bike': {
      const h = hop(0.28)
      bob = -h * unit * 0.55 + Math.sin(t * 47) * unit * 0.06
      rot = Math.sin(t * 7) * 0.06
      squash(h, 0.08)
      break
    }
    default: {
      // Carro, van, ônibus e trem: pulinhos na estrada, motor vibrando e a carroceria rebolando.
      const period = v.transport === 'bus' || v.transport === 'train' ? 0.55 : 0.42
      const h = hop(period)
      bob = -h * unit * (v.transport === 'train' ? 0.45 : 1.05) + Math.sin(t * 52) * unit * 0.09
      rot = Math.sin(t * 6.3) * 0.07 + Math.sin(t * 31) * 0.012
      squash(h, v.transport === 'train' ? 0.05 : 0.12)
    }
  }
  ctx.save()
  ctx.translate(pos.x, pos.y - lift + bob)
  ctx.rotate(rot)
  ctx.scale((mirror ? -1 : 1) * scale * sqx, scale * sqy)
  // Âncora: base do veículo (~80% da altura da imagem) no ponto da rota.
  ctx.drawImage(img, -size / 2, -size * 0.8, size, size)
  ctx.restore()
}

const easeOutBack = (x: number) => {
  if (x >= 1) return 1
  if (x <= 0) return 0
  const c = 1.9
  return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2
}

/** Rastro do avião, esteira do barco e poeira dos veículos por terra. */
function drawTrailFx(
  ctx: CanvasRenderingContext2D,
  v: NonNullable<FrameState['vehicle']>,
  env: OverlayEnv,
  unit: number,
  lift: number,
  size: number,
) {
  const pts = v.trail.map((c) => env.project(c))
  const pos = env.project(v.coord)
  ctx.save()
  ctx.lineCap = 'round'
  if (v.transport === 'plane' && v.altitude > 0.05) {
    // Rastro de condensação: some aos poucos atrás do avião.
    let prev = { x: pos.x, y: pos.y - lift * 0.9 }
    pts.forEach((p, i) => {
      const q = { x: p.x, y: p.y - lift * 0.9 }
      ctx.globalAlpha = 0.55 * v.altitude * (1 - i / pts.length) * v.pop
      ctx.strokeStyle = '#FFFFFF'
      ctx.lineWidth = unit * (0.9 - i * 0.06)
      ctx.beginPath()
      ctx.moveTo(prev.x, prev.y)
      ctx.lineTo(q.x, q.y)
      ctx.stroke()
      prev = q
    })
  } else if (v.transport === 'boat') {
    // Esteira em V.
    const tail = pts[3] ?? pts[pts.length - 1]
    const dx = pos.x - tail.x
    const dy = pos.y - tail.y
    const len = Math.hypot(dx, dy) || 1
    const nx = (-dy / len) * size * 0.28
    const ny = (dx / len) * size * 0.28
    ctx.strokeStyle = '#FFFFFF'
    ctx.lineWidth = unit * 0.5
    ctx.globalAlpha = 0.6 * v.pop
    for (const sgn of [1, -1]) {
      ctx.beginPath()
      ctx.moveTo(pos.x, pos.y)
      ctx.lineTo(tail.x + nx * sgn, tail.y + ny * sgn)
      ctx.stroke()
    }
  } else if (v.transport !== 'walk' && v.transport !== 'train') {
    // Poeira: nuvenzinhas que crescem e somem atrás das rodas.
    const phase = (v.progress * 400) % 1
    for (let i = 0; i < 5; i++) {
      const k = (i + phase) / 5
      const idx = Math.min(pts.length - 1, Math.floor(k * pts.length))
      const p = pts[idx]
      const r = unit * (0.5 + k * 1.6) * (v.transport === 'bike' ? 0.6 : 1)
      ctx.globalAlpha = 0.28 * (1 - k) * v.pop
      ctx.fillStyle = env.dark ? '#cbd5e1' : '#e7dcc8'
      ctx.beginPath()
      ctx.arc(p.x + Math.sin(i * 7.3) * unit * 0.6, p.y + size * 0.08 - k * unit, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}

/** Quebra o texto em até `maxLines` linhas que cabem em `maxW`. */
export function wrapText(measure: (s: string) => number, text: string, maxW: number, maxLines = 2): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let cur = ''
  for (const wd of words) {
    const next = cur ? cur + ' ' + wd : wd
    if (measure(next) <= maxW || !cur) cur = next
    else {
      lines.push(cur)
      cur = wd
      if (lines.length === maxLines) break
    }
  }
  if (lines.length < maxLines && cur) lines.push(cur)
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    let last = lines[maxLines - 1]
    while (last.length > 1 && measure(last + '…') > maxW) last = last.slice(0, -1)
    lines[maxLines - 1] = last.replace(/\s+$/, '') + '…'
  }
  return lines
}

function drawNote(ctx: CanvasRenderingContext2D, text: string, cx: number, top: number, maxW: number, unit: number) {
  ctx.save()
  ctx.font = `600 ${unit * 2.5}px Inter, sans-serif`
  const lines = wrapText((s) => ctx.measureText(s).width, text, maxW - unit * 5)
  const lh = unit * 3.4
  const bw = Math.min(maxW, Math.max(...lines.map((l) => ctx.measureText(l).width)) + unit * 5)
  const bh = lines.length * lh + unit * 2.6
  ctx.shadowColor = 'rgba(11,19,40,0.25)'
  ctx.shadowBlur = unit * 2
  roundRect(ctx, cx - bw / 2, top, bw, bh, unit * 2.2)
  ctx.fillStyle = 'rgba(255,255,255,0.95)'
  ctx.fill()
  ctx.shadowBlur = 0
  ctx.fillStyle = INK
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  lines.forEach((l, i) => ctx.fillText(l, cx, top + unit * 1.3 + lh * (i + 0.5)))
  ctx.restore()
}

function drawMountainGlyph(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  ctx.beginPath()
  ctx.moveTo(x - size, y + size * 0.7)
  ctx.lineTo(x - size * 0.25, y - size * 0.7)
  ctx.lineTo(x + size * 0.15, y - size * 0.05)
  ctx.lineTo(x + size * 0.45, y - size * 0.4)
  ctx.lineTo(x + size, y + size * 0.7)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  // Neve no pico.
  ctx.beginPath()
  ctx.moveTo(x - size * 0.48, y - size * 0.25)
  ctx.lineTo(x - size * 0.25, y - size * 0.7)
  ctx.lineTo(x - size * 0.02, y - size * 0.36)
  ctx.closePath()
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
}

function drawFocus(ctx: CanvasRenderingContext2D, tl: Timeline, st: FrameState, env: OverlayEnv, unit: number) {
  const f = st.focus
  if (!f || f.alpha <= 0) return
  const s = tl.stops[f.index]
  const stop = s.stop
  const slide = f.slide
  const media = slide ? env.media.get(`${f.index}:${slide.item}`) : undefined
  const item = slide ? galleryOf(stop)[slide.item] : undefined
  const { w, h } = env
  const square = w / h > 0.8
  ctx.save()
  ctx.globalAlpha = f.alpha
  const pop = 0.92 + 0.08 * f.alpha

  // Nome do lugar no alto (montanha ganha o pico e a altitude).
  const mountain = stop.kind === 'mountain'
  const nameY = square ? h * 0.1 : h * 0.12
  ctx.save()
  ctx.font = `800 ${unit * 4.6}px 'Plus Jakarta Sans', sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const tw = Math.min(ctx.measureText(stop.name).width, w * 0.8)
  const icon = mountain ? unit * 6 : 0
  ctx.translate(w / 2, nameY)
  ctx.scale(pop, pop)
  roundRect(ctx, -tw / 2 - unit * 3 - icon / 2, -unit * 4.2, tw + unit * 6 + icon, unit * 8.4, unit * 4.2)
  ctx.fillStyle = INK
  ctx.fill()
  if (mountain) drawMountainGlyph(ctx, -tw / 2 - icon / 2 + unit * 0.6, 0, unit * 2.2, SUN)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillText(stop.name, icon / 2, unit * 0.2, w * 0.8)
  ctx.restore()

  // Linha de baixo: altitude e data.
  const parts: string[] = []
  if (mountain && stop.altitude) parts.push(`▲ ${Math.round(stop.altitude).toLocaleString(env.locale)} m`)
  const date = formatDate(item?.takenAt ?? stop.date, env.locale)
  let badgeY = nameY + unit * 5.6
  if (parts.length) {
    ctx.save()
    ctx.font = `800 ${unit * 2.3}px 'Plus Jakarta Sans', sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const label = parts.join('  ')
    const lw = ctx.measureText(label).width + unit * 3.2
    roundRect(ctx, w / 2 - lw / 2, badgeY - unit * 1.2, lw, unit * 3.8, unit * 1.9)
    ctx.fillStyle = SUN
    ctx.fill()
    ctx.fillStyle = INK
    ctx.fillText(label, w / 2, badgeY + unit * 0.75)
    ctx.restore()
    badgeY += unit * 4.4
  }
  if (date && !media) {
    ctx.font = `700 ${unit * 1.9}px 'Plus Jakarta Sans', sans-serif`
    const bw = ctx.measureText(date).width + unit * 1.9 * 2.2 * 1.45
    drawDateBadge(ctx, date, w / 2 - bw / 2, badgeY, unit * 1.9)
  }

  // Legenda da parada, embaixo (abaixo da foto quando houver).
  if (stop.note) {
    const cardBottom = media && slide ? (square ? h * 0.56 : h * 0.5) + ((square ? w * 0.46 : w * 0.68) * 1.25) / 2 + unit : nameY + unit * 14
    drawNote(ctx, stop.note, w / 2, Math.min(cardBottom + unit * 4.5, h - unit * 15), w * 0.82, unit)
  }

  if (media && slide) {
    const cw = square ? w * 0.46 : w * 0.68
    const ch = cw * 1.25
    const cx = w / 2
    const cy = square ? h * 0.56 : h * 0.5
    const sp = 0.94 + 0.06 * slide.alpha
    ctx.save()
    ctx.globalAlpha = f.alpha * slide.alpha
    ctx.translate(cx, cy)
    ctx.scale(sp, sp)
    // Cada foto entra levemente girada para um lado, como fotos espalhadas na mesa.
    ctx.rotate(slide.item % 2 ? 0.035 : -0.03)
    ctx.shadowColor = 'rgba(11,19,40,0.35)'
    ctx.shadowBlur = unit * 4
    ctx.shadowOffsetY = unit * 1.2
    roundRect(ctx, -cw / 2 - unit, -ch / 2 - unit, cw + unit * 2, ch + unit * 2, unit * 2.4)
    ctx.fillStyle = '#FFFFFF'
    ctx.fill()
    ctx.shadowColor = 'transparent'
    roundRect(ctx, -cw / 2, -ch / 2, cw, ch, unit * 1.6)
    ctx.clip()
    const k = Math.max(cw / media.w, ch / media.h)
    // Foto parada ganha um zoom lento (efeito Ken Burns).
    const kb = item?.kind === 'photo' ? 1 + Math.min(1, slide.local / 2.6) * 0.06 : 1
    const dw = media.w * k * kb
    const dh = media.h * k * kb
    try {
      ctx.drawImage(media.el, -dw / 2, -dh / 2, dw, dh)
    } catch {
      ctx.fillStyle = SAND
      ctx.fillRect(-cw / 2, -ch / 2, cw, ch)
    }
    ctx.restore()
    ctx.save()
    ctx.globalAlpha = f.alpha * slide.alpha
    if (date) drawDateBadge(ctx, date, cx - cw / 2 + unit * 1.5, cy + ch / 2 - unit * 6.2, unit * 1.9)
    // Pontinhos: quantas fotos e vídeos esta parada tem.
    if (slide.count > 1) {
      const r = unit * 0.8
      const gap = unit * 2.6
      const x0 = cx - ((slide.count - 1) * gap) / 2
      for (let i = 0; i < slide.count; i++) {
        ctx.beginPath()
        ctx.arc(x0 + i * gap, cy + ch / 2 + unit * 4, i === slide.item ? r * 1.3 : r, 0, Math.PI * 2)
        ctx.fillStyle = i === slide.item ? '#FFFFFF' : 'rgba(255,255,255,0.55)'
        ctx.fill()
      }
    }
    ctx.restore()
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
  ctx.font = `800 ${unit * 4.4}px 'Plus Jakarta Sans', sans-serif`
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
  const fs = Math.max(10, unit * 1.55)
  const x = env.w - ww - unit * 2.4
  const y = env.h - wh - fs * 1.6 - unit * 2.4
  ctx.save()
  ctx.globalAlpha = 0.85
  ctx.drawImage(img, x, y, ww, wh)
  // Link do app embaixo do logo (cada vídeo postado leva gente nova)
  ctx.font = `700 ${fs}px Inter, sans-serif`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'top'
  ctx.lineWidth = fs * 0.28
  ctx.strokeStyle = 'rgba(20,33,61,0.55)'
  ctx.strokeText(APP_HOST, x + ww, y + wh + fs * 0.35)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillText(APP_HOST, x + ww, y + wh + fs * 0.35)
  ctx.restore()
}

/** Endereço curto do app, escrito nos vídeos. */
export const APP_HOST = 'travel-tracker-world.vercel.app'

const SUMMARY_LABELS: Record<string, { km: string; places: string; peaks: string; countries: string; highest: string }> = {
  pt: { km: 'km', places: 'lugares', peaks: 'montanhas', countries: 'países', highest: 'Ponto mais alto' },
  en: { km: 'km', places: 'places', peaks: 'mountains', countries: 'countries', highest: 'Highest point' },
  es: { km: 'km', places: 'lugares', peaks: 'montañas', countries: 'países', highest: 'Punto más alto' },
}
const labelsFor = (locale: string) => SUMMARY_LABELS[locale.slice(0, 2)] ?? SUMMARY_LABELS.en

/** Odômetro: km percorridos, no canto, enquanto o veículo anda. */
function drawOdometer(ctx: CanvasRenderingContext2D, tl: Timeline, st: FrameState, env: OverlayEnv, unit: number) {
  if (!tl.legs.length || st.summaryAlpha >= 1) return
  const a = st.vehicle ? 1 : st.km > 0 ? 0.85 : 0
  if (a <= 0) return
  const text = `${Math.round(st.km).toLocaleString(env.locale)} km`
  ctx.save()
  ctx.globalAlpha = a * (1 - st.summaryAlpha)
  ctx.font = `700 ${unit * 2.6}px 'Plus Jakarta Sans', sans-serif`
  const tw = ctx.measureText(text).width
  const x = unit * 3
  const y = env.h - unit * 9.5
  roundRect(ctx, x, y, tw + unit * 4, unit * 5, unit * 2.5)
  ctx.fillStyle = 'rgba(20,33,61,0.82)'
  ctx.fill()
  ctx.fillStyle = SUN
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + unit * 2, y + unit * 2.6)
  ctx.restore()
}

/** Resumo no fim: km, lugares, montanhas, países e o ponto mais alto. */
function drawSummary(ctx: CanvasRenderingContext2D, tl: Timeline, st: FrameState, env: OverlayEnv, unit: number) {
  const a = st.summaryAlpha
  if (a <= 0) return
  const L = labelsFor(env.locale)
  const s = tl.summary
  const items = [
    [Math.round(s.km).toLocaleString(env.locale), L.km],
    [String(s.places), L.places],
    ...(s.peaks ? [[String(s.peaks), L.peaks]] : []),
    ...(s.countries > 1 ? [[String(s.countries), L.countries]] : []),
  ]
  const cw = Math.min(env.w * 0.9, unit * 88)
  const ch = unit * (s.highest ? 23 : 16)
  const cx = (env.w - cw) / 2
  const cy = env.h - ch - unit * 12 + (1 - a) * unit * 6
  ctx.save()
  ctx.globalAlpha = a
  roundRect(ctx, cx, cy, cw, ch, unit * 4)
  ctx.fillStyle = 'rgba(20,33,61,0.9)'
  ctx.fill()
  const col = cw / items.length
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  items.forEach(([v, l], i) => {
    const x = cx + col * i + col / 2
    ctx.fillStyle = '#FFFFFF'
    ctx.font = `800 ${unit * 4.6}px 'Plus Jakarta Sans', sans-serif`
    ctx.fillText(v, x, cy + unit * 6, col * 0.92)
    ctx.fillStyle = 'rgba(255,255,255,0.75)'
    ctx.font = `600 ${unit * 2.2}px Inter, sans-serif`
    ctx.fillText(l, x, cy + unit * 10.6, col * 0.92)
  })
  if (s.highest) {
    ctx.fillStyle = SUN
    ctx.font = `700 ${unit * 2.5}px 'Plus Jakarta Sans', sans-serif`
    ctx.fillText(`▲ ${L.highest}: ${s.highest.name} · ${Math.round(s.highest.altitude).toLocaleString(env.locale)} m`, env.w / 2, cy + unit * 17.5, cw * 0.92)
  }
  ctx.restore()
}

/** Desenha tudo que fica por cima do mapa. Usado pela prévia e pela exportação. */
// ---------- Final: a marca se monta na tela ----------

type Pt = [number, number]
const cubicPts = (p0: Pt, p1: Pt, p2: Pt, p3: Pt, n: number): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    const u = 1 - t
    return [
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]
  })
const quadPts = (p0: Pt, p1: Pt, p2: Pt, n: number): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    const u = 1 - t
    return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]
  })
// Mesmo desenho do símbolo (simbolo.svg, 120×136): arco tracejado, sol, ponto, avião e pino.
const ARC1: Pt[] = [...cubicPts([12, 78], [14, 52], [30, 34], [54, 33], 40), [80, 33]]
const ARC2: Pt[] = [[54, 44], [54, 102], ...quadPts([54, 102], [54, 124], [74, 124], 20).slice(1)]
const PLANE =
  'M14,0 C14,-2 12,-2.6 10,-2.6 L3,-2.6 L-4,-12 L-8,-12 L-3,-2.6 L-9,-2.6 L-12,-6.5 L-14.5,-6.5 L-12.5,0 L-14.5,6.5 L-12,6.5 L-9,2.6 L-3,2.6 L-8,12 L-4,12 L3,2.6 L10,2.6 C12,2.6 14,2 14,0 Z'
const PIN = 'M0,0 C-7,-9 -12,-14 -12,-21 A12,12 0 1 1 12,-21 C12,-14 7,-9 0,0 Z'
let planePath: Path2D | undefined
let pinPath: Path2D | undefined

function strokePartial(ctx: CanvasRenderingContext2D, pts: Pt[], f: number) {
  if (f <= 0) return
  const lens = [0]
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  const target = lens[lens.length - 1] * Math.min(1, f)
  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) {
    if (lens[i] <= target) ctx.lineTo(pts[i][0], pts[i][1])
    else {
      const k = (target - lens[i - 1]) / (lens[i] - lens[i - 1])
      ctx.lineTo(pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k)
      break
    }
  }
  ctx.stroke()
}

const span = (p: number, a: number, b: number) => Math.max(0, Math.min(1, (p - a) / (b - a)))

export function drawEndCard(ctx: CanvasRenderingContext2D, p: number, env: OverlayEnv, unit: number) {
  if (p <= 0) return
  const { w, h } = env
  planePath ??= new Path2D(PLANE)
  pinPath ??= new Path2D(PIN)
  ctx.save()
  // Fundo azul-marinho cobrindo o mapa.
  ctx.globalAlpha = easeOutCubic(span(p, 0, 0.14))
  const g = ctx.createRadialGradient(w / 2, h * 0.42, 0, w / 2, h * 0.42, Math.max(w, h) * 0.75)
  g.addColorStop(0, '#1d2d52')
  g.addColorStop(1, INK)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  ctx.globalAlpha = 1

  // Símbolo, centralizado um pouco acima do meio.
  const square = w / h > 0.8
  const size = (square ? h * 0.34 : Math.min(w * 0.42, h * 0.26)) / 136
  const ox = w / 2 - 60 * size
  const oy = (square ? h * 0.36 : h * 0.4) - 68 * size - (square ? h * 0.06 : h * 0.03)
  ctx.save()
  ctx.translate(ox, oy)
  ctx.scale(size, size)
  ctx.lineCap = 'round'
  // Sol
  const sun = easeOutBack(span(p, 0.1, 0.28))
  if (sun > 0) {
    ctx.beginPath()
    ctx.arc(97, 24, 17 * sun, 0, Math.PI * 2)
    ctx.fillStyle = SUN
    ctx.fill()
  }
  // Ponto de partida
  const dot = easeOutBack(span(p, 0.14, 0.3))
  if (dot > 0) {
    ctx.beginPath()
    ctx.arc(12, 80, 7.5 * dot, 0, Math.PI * 2)
    ctx.fillStyle = OCEAN
    ctx.fill()
  }
  // Arcos tracejados se desenhando
  ctx.strokeStyle = '#F25C2A'
  ctx.lineWidth = 4.5
  ctx.setLineDash([7, 7])
  strokePartial(ctx, ARC1, easeInOutQuad(span(p, 0.2, 0.46)))
  strokePartial(ctx, ARC2, easeInOutQuad(span(p, 0.48, 0.66)))
  ctx.setLineDash([])
  // Avião voa até o lugar dele no fim do primeiro arco
  const fly = span(p, 0.3, 0.5)
  if (fly > 0) {
    const e = easeOutCubic(fly)
    const x = 40 + (90 - 40) * e
    const y = 52 + (38 - 52) * e
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(((28 - 20 * (1 - e)) * Math.PI) / 180)
    ctx.scale(1.4, 1.4)
    ctx.globalAlpha = Math.min(1, fly * 3)
    ctx.fillStyle = '#F25C2A'
    ctx.fill(planePath)
    ctx.restore()
  }
  // Pino cai no fim do segundo arco
  const pin = span(p, 0.62, 0.76)
  if (pin > 0) {
    const drop = easeOutBounce(pin)
    ctx.save()
    ctx.translate(92, 128 - (1 - drop) * 40)
    ctx.globalAlpha = Math.min(1, pin * 4)
    ctx.fillStyle = '#F25C2A'
    ctx.fill(pinPath)
    ctx.beginPath()
    ctx.arc(0, -21, 4.5, 0, Math.PI * 2)
    ctx.fillStyle = '#FBF8F3'
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()

  // Nome do app
  const nameA = easeOutCubic(span(p, 0.6, 0.78))
  const textY = oy + 136 * size + unit * (square ? 6 : 8)
  if (nameA > 0) {
    ctx.globalAlpha = nameA
    ctx.fillStyle = '#FFFFFF'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `800 ${unit * 6.2}px 'Plus Jakarta Sans', sans-serif`
    ctx.fillText('Travel Tracker World', w / 2, textY + (1 - nameA) * unit * 3, w * 0.9)
  }
  // Assinatura, letra por letra
  const tag = 'EVERY SECOND COUNTS'
  const tagP = span(p, 0.74, 0.94)
  if (tagP > 0) {
    ctx.font = `700 ${unit * 2.6}px Inter, sans-serif`
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    const spacing = unit * 0.7
    const widths = [...tag].map((c) => ctx.measureText(c).width + spacing)
    const total = widths.reduce((a, b) => a + b, 0) - spacing
    let x = w / 2 - total / 2
    const y = textY + unit * 7
    const shown = tagP * tag.length
    ;[...tag].forEach((c, i) => {
      const a = Math.max(0, Math.min(1, shown - i))
      if (a > 0) {
        ctx.globalAlpha = a
        ctx.fillStyle = SUN
        ctx.fillText(c, x, y + (1 - a) * unit)
      }
      x += widths[i]
    })
    // Traço embaixo
    ctx.globalAlpha = easeOutCubic(span(p, 0.88, 1))
    ctx.fillStyle = '#F25C2A'
    const lw = total * easeOutCubic(span(p, 0.88, 1))
    roundRect(ctx, w / 2 - lw / 2, y + unit * 3, lw, unit * 0.5, unit * 0.25)
    ctx.fill()
    // Endereço do app, para quem viu o vídeo fazer o seu
    const urlA = easeOutCubic(span(p, 0.9, 1))
    if (urlA > 0) {
      ctx.globalAlpha = urlA
      ctx.textAlign = 'center'
      ctx.fillStyle = 'rgba(255,255,255,0.92)'
      ctx.font = `600 ${unit * 2.3}px Inter, sans-serif`
      ctx.fillText(APP_HOST, w / 2, y + unit * 7.5, w * 0.9)
      if (env.aiBy) {
        const lbl = { pt: 'Roteiro criado com', en: 'Itinerary created with', es: 'Itinerario creado con' }[env.locale.slice(0, 2) as 'pt'] ?? 'Itinerary created with'
        ctx.fillStyle = SUN
        ctx.font = `600 ${unit * 2.1}px Inter, sans-serif`
        ctx.fillText(`✨ ${lbl} ${env.aiBy}`, w / 2, y + unit * 11, w * 0.9)
      }
    }
  }
  ctx.restore()
}

const easeOutCubic = (x: number) => 1 - (1 - x) ** 3
const easeInOutQuad = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2)
function easeOutBounce(x: number): number {
  const n1 = 7.5625
  const d1 = 2.75
  if (x < 1 / d1) return n1 * x * x
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375
  return n1 * (x -= 2.625 / d1) * x + 0.984375
}

export function drawOverlay(ctx: CanvasRenderingContext2D, tl: Timeline, st: FrameState, env: OverlayEnv) {
  // Unidade relativa ao lado menor: o mesmo desenho em qualquer resolução.
  const unit = Math.min(env.w, env.h) / 100
  drawRoute(ctx, tl, st, env, unit)
  drawPins(ctx, tl, st, env, unit)
  drawVehicle(ctx, st, env, unit)
  drawFocus(ctx, tl, st, env, unit)
  drawTitle(ctx, tl, st, env, unit)
  drawOdometer(ctx, tl, st, env, unit)
  drawSummary(ctx, tl, st, env, unit)
  if (st.endCard < 1) drawWatermark(ctx, env, unit)
  drawEndCard(ctx, st.endCard, env, unit)
}
