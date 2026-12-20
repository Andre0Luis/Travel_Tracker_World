import { describe, expect, it } from 'vitest'
import { distanceKm, greatCircle, legPath, pointAt, polyline, sliceTo, unwrap } from '../geo/geo'
import { pickDiagonal } from '../anim/overlay'

describe('geo', () => {
  it('mede distâncias reais', () => {
    // Lisboa–Madri ≈ 503 km
    expect(distanceKm([-9.14, 38.72], [-3.7, 40.42])).toBeGreaterThan(480)
    expect(distanceKm([-9.14, 38.72], [-3.7, 40.42])).toBeLessThan(520)
  })

  it('grande círculo começa e termina nas cidades', () => {
    const pts = greatCircle([-46.63, -23.55], [2.35, 48.85])
    expect(pts[0][0]).toBeCloseTo(-46.63, 3)
    expect(pts[pts.length - 1][1]).toBeCloseTo(48.85, 3)
  })

  it('não dá salto no antimeridiano', () => {
    const pts = legPath([139.7, 35.7], [-122.4, 37.8], 'plane') // Tóquio → São Francisco
    for (let i = 1; i < pts.length; i++) expect(Math.abs(pts[i][0] - pts[i - 1][0])).toBeLessThan(10)
    expect(pts[pts.length - 1][0]).toBeCloseTo(-122.4 + 360, 3)
  })

  it('unwrap mantém longitudes contínuas', () => {
    expect(unwrap([[170, 0], [-170, 0]])[1][0]).toBe(190)
  })

  it('interpola ao longo da linha', () => {
    const pl = polyline([[0, 0], [10, 0]])
    expect(pointAt(pl, 0.5)[0]).toBeCloseTo(5, 5)
    const s = sliceTo(pl, 0.25)
    expect(s[s.length - 1][0]).toBeCloseTo(2.5, 5)
  })
})

describe('diagonais do veículo', () => {
  it('escolhe a vista certa', () => {
    expect(pickDiagonal(-1, 1)).toEqual({ view: 'front', mirror: false }) // sudoeste
    expect(pickDiagonal(1, 1)).toEqual({ view: 'front', mirror: true }) // sudeste
    expect(pickDiagonal(1, -1)).toEqual({ view: 'back', mirror: false }) // nordeste
    expect(pickDiagonal(-1, -1)).toEqual({ view: 'back', mirror: true }) // noroeste
  })
})
