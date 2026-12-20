import { describe, expect, it } from 'vitest'
import { buildTimeline, MAX_DURATION } from '../anim/timeline'
import { frameAt } from '../anim/frame'
import { emptyTrip, migrateTrip, type StopMedia, type Trip } from '../model/types'

function trip(n: number): Trip {
  const t = emptyTrip('Teste')
  t.stops = Array.from({ length: n }, (_, i) => ({ id: String(i), name: 'C' + i, coord: [-40 + i * 7, -10 + i * 3] as [number, number] }))
  t.legs = Array.from({ length: n - 1 }, (_, i) => ({ transport: i % 2 ? 'car' : 'plane' }))
  return t
}

describe('timeline', () => {
  it('respeita o limite de 60 s', () => {
    const tl = buildTimeline(trip(40), { w: 432, h: 768 })
    expect(tl.duration).toBeLessThanOrEqual(MAX_DURATION + 0.001)
  })

  it('trechos e paradas em ordem', () => {
    const tl = buildTimeline(trip(4), { w: 432, h: 768 })
    for (const leg of tl.legs) {
      expect(leg.end).toBeGreaterThan(leg.start)
      expect(tl.stops[leg.index].holdEnd).toBeCloseTo(leg.start, 6)
      expect(tl.stops[leg.index + 1].holdStart).toBeCloseTo(leg.end, 6)
    }
  })

  it('veículo aparece durante o trecho e o avião sobe no meio', () => {
    const tl = buildTimeline(trip(3), { w: 432, h: 768 })
    const leg = tl.legs[0]
    const mid = frameAt(tl, (leg.start + leg.end) / 2)
    expect(mid.vehicle?.transport).toBe('plane')
    expect(mid.vehicle!.altitude).toBeGreaterThan(0.9)
    expect(frameAt(tl, tl.duration).vehicle).toBeUndefined()
  })

  it('mostra todas as fotos da parada antes de partir', () => {
    const t = trip(3)
    const photo = (id: string): StopMedia => ({ blobId: id, kind: 'photo', mime: 'image/jpeg' })
    t.stops[1].gallery = [photo('a'), photo('b'), { blobId: 'c', kind: 'video', mime: 'video/mp4', duration: 4 }]
    const tl = buildTimeline(t, { w: 432, h: 768 })
    const s = tl.stops[1]
    expect(s.slides.map((x) => x.item)).toEqual([0, 1, 2])
    // Cada slide termina antes do próximo começar e todos antes da partida.
    for (let i = 1; i < s.slides.length; i++) expect(s.slides[i].start).toBeGreaterThanOrEqual(s.slides[i - 1].end)
    expect(s.holdStart + s.slides[2].end).toBeLessThanOrEqual(s.holdEnd + 1e-6)
    const mid = frameAt(tl, s.holdStart + (s.slides[1].start + s.slides[1].end) / 2)
    expect(mid.focus?.index).toBe(1)
    expect(mid.focus?.slide?.item).toBe(1)
    expect(mid.vehicle).toBeUndefined()
  })

  it('converte a mídia única das versões antigas em galeria', () => {
    const t = trip(2)
    t.stops[0].media = { blobId: 'x', kind: 'photo', mime: 'image/jpeg' }
    const m = migrateTrip(t)
    expect(m.stops[0].media).toBeUndefined()
    expect(m.stops[0].gallery?.[0].blobId).toBe('x')
  })
})
