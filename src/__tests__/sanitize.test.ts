import { describe, expect, it } from 'vitest'
import { sanitizeTrip } from '../model/sanitize'

describe('sanitizeTrip', () => {
  it('descarta campos estranhos e valores perigosos', () => {
    const evil = {
      id: 'abc-1',
      title: '<img src=x onerror=alert(1)>'.repeat(20),
      __proto__polluted: true,
      stops: [
        { id: 'a', name: 'Lisboa', coord: [-9.1, 38.7], gallery: [{ blobId: 'b1', kind: 'photo', mime: 'text/html' }, { blobId: '../x', kind: 'photo', mime: 'image/jpeg' }] },
        { id: 'b', name: 'Porto', coord: [-8.6, 41.1], kind: 'mountain', altitude: 1e9, date: '2026-01-01T00:00<script>' },
        { name: 'sem coord' },
      ],
      legs: [{ transport: 'rocket' }],
      style: { map: 'javascript:alert(1)', routeColor: 'red;background:url(x)', speed: 999, aspect: '1:1' },
    }
    const t = sanitizeTrip(evil)!
    expect(t.title.length).toBeLessThanOrEqual(120)
    expect(Object.keys(t)).not.toContain('__proto__polluted')
    expect(t.stops).toHaveLength(2)
    expect(t.stops[0].gallery).toBeUndefined()
    expect(t.stops[1].altitude).toBeUndefined()
    expect(t.stops[1].date).toBeUndefined()
    expect(t.legs).toEqual([{ transport: 'plane' }])
    expect(t.style).toEqual({ map: 'colorful', routeColor: '#F25C2A', speed: 1, aspect: '1:1', relief: true })
  })

  it('recusa viagem sem id válido', () => {
    expect(sanitizeTrip({ id: 'a/b', stops: [] })).toBeUndefined()
    expect(sanitizeTrip('x')).toBeUndefined()
  })
})
