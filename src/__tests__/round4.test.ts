import { describe, expect, it } from 'vitest'
import { bendFromHandle, bendHandle, defaultBend, legPath } from '../geo/geo'
import { tripToGpx, gpxFileName } from '../export/gpx'
import { wrapText } from '../anim/overlay'
import { sanitizeTrip } from '../model/sanitize'
import { demoTrip } from '../model/demo'
import type { LngLat } from '../model/types'

const sp: LngLat = [-46.63, -23.55]
const rio: LngLat = [-43.2, -22.9]

describe('curvatura', () => {
  it('avião tem curva leve por padrão e reta com bend 0', () => {
    const curved = legPath(sp, rio, 'plane')
    const straight = legPath(sp, rio, 'plane', { transport: 'plane', bend: 0 })
    const mid = (p: LngLat[]) => p[Math.floor(p.length / 2)]
    expect(defaultBend('plane')).toBeGreaterThan(0)
    expect(Math.abs(mid(curved)[1] - mid(straight)[1]) + Math.abs(mid(curved)[0] - mid(straight)[0])).toBeGreaterThan(0.1)
  })
  it('alça arrastada vira a mesma curvatura', () => {
    for (const bend of [0.3, -0.2, 0.5]) {
      for (const t of ['plane', 'boat'] as const) {
        const h = bendHandle(sp, rio, t, { transport: t, bend })
        expect(bendFromHandle(sp, rio, t, h)).toBeCloseTo(bend, 2)
      }
    }
  })
  it('perto do meio vira reta', () => {
    const h = bendHandle(sp, rio, 'boat', { transport: 'boat', bend: 0.01 })
    expect(bendFromHandle(sp, rio, 'boat', h)).toBe(0)
  })
})

describe('GPX', () => {
  it('gera waypoints e segmentos, com texto escapado', () => {
    const tr = demoTrip('Montanhas & <Guatemala>')
    const g = tripToGpx(tr)
    expect(g).toContain('<gpx version="1.1"')
    expect(g).toContain('Montanhas &amp; &lt;Guatemala&gt;')
    expect((g.match(/<wpt /g) || []).length).toBe(tr.stops.length)
    expect((g.match(/<trkseg>/g) || []).length).toBe(tr.stops.length - 1)
    expect(g).toContain('<sym>Summit</sym>')
    expect(gpxFileName(tr)).toBe('montanhas-guatemala.gpx')
  })
})

describe('legenda e pausa', () => {
  it('quebra em até duas linhas com reticências', () => {
    const lines = wrapText((s) => s.length * 10, 'uma legenda bem comprida que não cabe numa linha só de jeito nenhum', 200)
    expect(lines.length).toBe(2)
    expect(lines[1].endsWith('…')).toBe(true)
  })
  it('sanitize guarda nota, pausa e curvatura válidas', () => {
    const tr = sanitizeTrip({
      id: 'x1',
      title: 't',
      stops: [
        { id: 'a', name: 'A', coord: [0, 0], note: '  cume às 6h  ', pause: 'long' },
        { id: 'b', name: 'B', coord: [1, 1], pause: 'eterna', note: 'x'.repeat(500) },
      ],
      legs: [{ transport: 'boat', bend: 0.3 }],
      style: { map: 'satellite' },
    })!
    expect(tr.stops[0].note).toBe('cume às 6h')
    expect(tr.stops[0].pause).toBe('long')
    expect(tr.stops[1].pause).toBeUndefined()
    expect(tr.stops[1].note!.length).toBe(90)
    expect(tr.legs[0].bend).toBe(0.3)
    expect(tr.style.map).toBe('satellite')
    const bad = sanitizeTrip({ id: 'x2', title: 't', stops: [], legs: [{ transport: 'boat', bend: 9 }] })!
    expect(bad.legs[0]?.bend).toBeUndefined()
  })
})

import { buildTimeline } from '../anim/timeline'
import { frameAt } from '../anim/frame'

describe('zoom nos lugares', () => {
  it('perto e bem perto chegam mais perto, e a montanha gira mais', () => {
    const base = demoTrip('x')
    const vp = { w: 1080, h: 1920 }
    const z = (zoom?: 'close' | 'closer') => buildTimeline({ ...base, style: { ...base.style, zoom } }, vp)
    const [n, c, cc] = [z(), z('close'), z('closer')]
    expect(c.stops[1].zoom).toBeGreaterThan(n.stops[1].zoom)
    expect(cc.stops[1].zoom).toBeGreaterThan(c.stops[1].zoom)
    const peak = (tl: ReturnType<typeof buildTimeline>) => {
      const s = tl.stops.find((x) => x.stop.kind === 'mountain')!
      const end = frameAt(tl, s.holdStart + 0.05).camera.bearing ?? 0
      const mid = frameAt(tl, (s.holdStart + s.holdEnd) / 2)
      return { turn: Math.abs((frameAt(tl, s.holdEnd - 0.75).camera.bearing ?? 0) - end), zoom: mid.camera.zoom }
    }
    expect(peak(cc).turn).toBeGreaterThan(peak(n).turn)
    expect(peak(cc).zoom).toBeGreaterThan(peak(n).zoom)
  })
})

import { cruise } from '../anim/frame'

describe('trechos curtos sem tranco', () => {
  it('velocidade máxima fica perto da média', () => {
    let peak = 0
    for (let i = 1; i <= 100; i++) peak = Math.max(peak, (cruise(i / 100) - cruise((i - 1) / 100)) * 100)
    expect(peak).toBeLessThan(1.3)
    expect(cruise(0)).toBe(0)
    expect(cruise(1)).toBe(1)
    expect(cruise(0.5)).toBeCloseTo(0.5, 5)
  })
  it('no roteiro longo, trechos curtos continuam com tempo de sobra', () => {
    const tl = buildTimeline(demoTrip('x'), { w: 1080, h: 1920 })
    const short = tl.legs.filter((l) => l.km < 60)
    expect(short.length).toBeGreaterThan(0)
    for (const l of short) expect(l.end - l.start).toBeGreaterThanOrEqual(1.5)
    expect(tl.duration).toBeLessThanOrEqual(90.01)
  })
  it('o vídeo termina com a marca se montando', () => {
    const tl = buildTimeline(demoTrip('x'), { w: 1080, h: 1920 })
    expect(frameAt(tl, tl.duration - 0.01).endCard).toBeGreaterThan(0.99)
    expect(frameAt(tl, tl.outroStart + 1).endCard).toBe(0)
  })
})

import { aiPrompt } from '../screens/CreateFromLink'
import { parseMagicLink } from '../model/magicLink'
import { fitGallery, galleryHasRoom, type StopMedia } from '../model/types'
describe('criar com IA e limite de mídia', () => {
  it('o pedido leva o formato do link e o exemplo funciona', () => {
    const p = aiPrompt('Fui ao Pico Paraná', 'https://x.app/', 'pt')
    expect(p).toContain('Viagem: Fui ao Pico Paraná')
    expect(p).toContain('https://x.app/#/criar?titulo=')
    const ex = p.match(/stops, use only the trip described above\): \S+#\/criar\?(\S+)/)![1]
    expect(parseMagicLink(ex)!.stops.length).toBe(3)
    expect(p).toContain('https://x.app/llms.txt')
    expect(p).not.toMatch(/Embu|Guatemala|Paran%C3%A1/)
  })
  it('3 fotos ou 1 vídeo', () => {
    const ph = (n: number): StopMedia => ({ blobId: 'p' + n, kind: 'photo', mime: 'image/jpeg' })
    const vd: StopMedia = { blobId: 'v', kind: 'video', mime: 'video/mp4' }
    expect(fitGallery([ph(1), ph(2), ph(3), ph(4)]).length).toBe(3)
    expect(fitGallery([ph(1), vd, ph(2)])).toEqual([vd])
    expect(galleryHasRoom([ph(1), ph(2)])).toBe(true)
    expect(galleryHasRoom([vd])).toBe(false)
    expect(galleryHasRoom([ph(1), ph(2), ph(3)])).toBe(false)
  })
})

import { pickNear } from '../screens/CreateFromLink'
describe('link mágico: lugar perto da parada anterior', () => {
  it('prefere a Pedra Furada do Brasil quando a anterior é no Brasil', () => {
    const spain = { name: 'Pedra Furada', coord: [-8.5, 42.6] as [number, number] }
    const rj = { name: 'Pedra Furada', coord: [-44.6, -22.4] as [number, number] }
    expect(pickNear([spain, rj], [-46.8, -23.9])).toBe(rj)
    expect(pickNear([spain, rj])).toBe(spain)
  })
})

import { visitSource, statKey, countryOf } from '../cloud/stats'
import { shareTargets } from '../components/ShareApp'
describe('estatísticas de uso', () => {
  it('descobre de onde veio a visita', () => {
    expect(visitSource('?src=instagram', '')).toBe('instagram')
    expect(visitSource('?utm_source=WhatsApp', '')).toBe('whatsapp')
    expect(visitSource('?src=blabla', '')).toBe('other')
    expect(visitSource('', 'https://l.instagram.com/?u=x')).toBe('instagram')
    expect(visitSource('', 'https://t.co/abc')).toBe('x')
    expect(visitSource('', '')).toBe('direct')
  })
  it('chaves seguras e países', () => {
    expect(statKey('São Paulo!')).toBe('sao_paulo')
    expect(statKey('')).toBe(null)
    expect(countryOf('Paraná, Brasil')).toBe('brasil')
    expect(countryOf(undefined)).toBe(null)
  })
  it('cada rede leva um link marcado', () => {
    const t = shareTargets('Oi', 'https://a.app/')
    expect(decodeURIComponent(t.find((x) => x.id === 'whatsapp')!.href)).toContain('https://a.app/?src=whatsapp')
    expect(decodeURIComponent(t.find((x) => x.id === 'facebook')!.href)).toContain('https://a.app/?src=facebook')
  })
})

import { cleanAiName } from '../model/sanitize'
describe('crédito da IA no link mágico', () => {
  it('lê ?ia= e limpa o nome', () => {
    expect(parseMagicLink('titulo=T&p=A@1,2&p=B@3,4&ia=Muse')!.ai).toBe('Muse')
    expect(parseMagicLink('p=A@1,2&p=B@3,4')!.ai).toBeUndefined()
    expect(cleanAiName('<script>Chat GPT</script>')).toBe('scriptChat GPTscript')
    expect(cleanAiName('x')).toBeUndefined()
  })
})
