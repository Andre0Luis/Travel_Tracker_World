import { describe, expect, it } from 'vitest'
import { decodePolyline, encodePolyline, needsRoad, routeKey, simplify, storedRoad } from '../geo/roads'
import { legPath } from '../geo/geo'
import { sanitizeTrip } from '../model/sanitize'
import type { LngLat } from '../model/types'

const A: LngLat = [-46.8, -23.83]
const B: LngLat = [-48.83, -25.25]

describe('estradas', () => {
  it('codifica e decodifica polyline', () => {
    const pts: LngLat[] = [A, [-47.1, -24.2], B]
    const back = decodePolyline(encodePolyline(pts))
    back.forEach((p, i) => {
      expect(p[0]).toBeCloseTo(pts[i][0], 5)
      expect(p[1]).toBeCloseTo(pts[i][1], 5)
    })
  })

  it('simplifica para caber no limite', () => {
    const pts: LngLat[] = Array.from({ length: 2000 }, (_, i) => [i / 1000, Math.sin(i / 50) * 0.1])
    const s = simplify(pts, 400)
    expect(s.length).toBeLessThanOrEqual(400)
    expect(s[0]).toEqual(pts[0])
    expect(s[s.length - 1]).toEqual(pts[pts.length - 1])
  })

  it('só pede estrada para transporte por terra', () => {
    expect(needsRoad(A, B, { transport: 'car' })).toBe(routeKey(A, B, 'car'))
    expect(needsRoad(A, B, { transport: 'plane' })).toBeUndefined()
    expect(needsRoad(A, B, { transport: 'train' })).toBeUndefined()
    expect(needsRoad(A, B, { transport: 'car', straight: true })).toBeUndefined()
    // Brasil → Guatemala de carro: longe demais, fica a curva.
    expect(needsRoad(A, [-90.7, 14.6], { transport: 'walk' })).toBeUndefined()
  })

  it('usa a rota guardada só se as pontas e o modo baterem', () => {
    const mid: LngLat = [-47.5, -24.9]
    const route = { key: routeKey(A, B, 'car'), line: encodePolyline([A, mid, B]) }
    expect(storedRoad(A, B, { transport: 'car', route })?.length).toBe(3)
    expect(storedRoad(A, B, { transport: 'bike', route })).toBeUndefined()
    expect(storedRoad(A, [-48, -25], { transport: 'car', route })).toBeUndefined()
    expect(legPath(A, B, 'car', { transport: 'car', route }).length).toBe(3)
    expect(legPath(A, B, 'car', { transport: 'car', route, straight: true }).length).toBeGreaterThan(3)
  })

  it('o saneamento mantém rota válida e descarta lixo', () => {
    const stops = [
      { id: 'a', name: 'A', coord: A },
      { id: 'b', name: 'B', coord: B },
    ]
    const good = { key: routeKey(A, B, 'car'), line: encodePolyline([A, B]), km: 312.4 }
    const t1 = sanitizeTrip({ id: 't1', title: 'x', stops, legs: [{ transport: 'car', route: good }] })
    expect(t1?.legs[0].route).toEqual(good)
    const t2 = sanitizeTrip({ id: 't2', title: 'x', stops, legs: [{ transport: 'car', route: { key: '<script>', line: 'a' } }] })
    expect(t2?.legs[0].route).toBeUndefined()
  })
})

import { demoTrip } from '../model/demo'
describe('roteiro de exemplo', () => {
  it('tem um trecho para cada par de paradas e passa pelo Lago Atitlán de barco', () => {
    const d = demoTrip('x')
    expect(d.legs.length).toBe(d.stops.length - 1)
    const i = d.stops.findIndex((s) => s.name === 'San Juan La Laguna')
    expect(d.legs[i - 1].transport).toBe('boat')
    expect(d.legs[i].transport).toBe('boat')
    expect(d.legs[i - 2].transport).toBe('van')
  })
})
describe('vulcão no exemplo', () => {
  it('sobe o Volcán de Fuego saindo de Antigua', () => {
    const d = demoTrip('x')
    const i = d.stops.findIndex((s) => s.name === 'Volcán de Fuego')
    expect(d.stops[i - 1].name).toBe('Antigua Guatemala')
    expect(d.stops[i + 1].name).toBe('Antigua Guatemala')
    expect(d.stops[i + 2].name).toBe('Tikal')
    expect(d.stops[i].altitude).toBe(3763)
  })
})

import { buildMagicLink, parseMagicLink } from '../model/magicLink'
describe('link mágico', () => {
  it('lê paradas, transporte, montanha, data e coordenadas', () => {
    const r = parseMagicLink('titulo=Teste&p=Lisboa@38.72,-9.14&p=Pico%20Paran%C3%A1%5E1877~car%232026-04-18&p=%3Cscript%3EPorto~train')!
    expect(r.title).toBe('Teste')
    expect(r.stops[0]).toEqual({ name: 'Lisboa', coord: [-9.14, 38.72] })
    expect(r.stops[1]).toMatchObject({ name: 'Pico Paraná', mountain: true, altitude: 1877, transport: 'car', date: '2026-04-18' })
    expect(r.stops[2].name).toBe('scriptPorto')
    expect(r.stops[2].transport).toBe('train')
  })
  it('ida e volta pelo construtor', () => {
    const t = { title: 'X', stops: [{ name: 'A', coord: [1, 2] as [number, number] }, { name: 'B', transport: 'bus' as const, mountain: true }] }
    const url = buildMagicLink('https://x.app/', t)
    expect(parseMagicLink(url.split('#/criar?')[1])).toEqual(t)
  })
})
