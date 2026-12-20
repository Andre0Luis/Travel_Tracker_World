import { describe, expect, it } from 'vitest'
import { activityToTransport, parseLatLng, parseTimelineJson } from '../import/googleTimeline'
import { clusterPlaces, detectTrips, mergeTrips, splitTrip } from '../import/detectTrips'

const SP = { lat: -23.55, lng: -46.63 } // casa: São Paulo
const RIO = { lat: -22.91, lng: -43.17 }
const PAR = { lat: 48.85, lng: 2.35 }
const ROM = { lat: 41.9, lng: 12.5 }

const day = (d: number, h = 0) => new Date(Date.UTC(2025, 0, d, h)).toISOString()
const android = (p: { lat: number; lng: number }) => `${p.lat}°, ${p.lng}°`
const ios = (p: { lat: number; lng: number }) => `geo:${p.lat},${p.lng}`

const androidFile = {
  semanticSegments: [
    { startTime: day(1), endTime: day(10), visit: { hierarchyLevel: 0, topCandidate: { placeLocation: { latLng: android(SP) } } } },
    { startTime: day(10), endTime: day(10, 12), activity: { start: { latLng: android(SP) }, end: { latLng: android(PAR) }, distanceMeters: 9_400_000, topCandidate: { type: 'FLYING' } } },
    { startTime: day(11), endTime: day(14), visit: { hierarchyLevel: 0, topCandidate: { placeLocation: { latLng: android(PAR) } } } },
    { startTime: day(14), endTime: day(14, 8), activity: { start: { latLng: android(PAR) }, end: { latLng: android(ROM) }, distanceMeters: 1_100_000, topCandidate: { type: 'IN_TRAIN' } } },
    { startTime: day(14, 9), endTime: day(18), visit: { hierarchyLevel: 0, topCandidate: { placeLocation: { latLng: android(ROM) } } } },
    { startTime: day(19), endTime: day(25), visit: { hierarchyLevel: 0, topCandidate: { placeLocation: { latLng: android(SP) } } } },
    { startTime: day(26), endTime: day(28), visit: { hierarchyLevel: 0, topCandidate: { placeLocation: { latLng: android(RIO) } } } },
    { startTime: day(28, 5), endTime: day(31), visit: { hierarchyLevel: 0, topCandidate: { placeLocation: { latLng: android(SP) } } } },
  ],
}

describe('leitura dos formatos', () => {
  it('coordenadas de Android e iPhone', () => {
    expect(parseLatLng('-23.5505°, -46.6333°')).toEqual([-46.6333, -23.5505])
    expect(parseLatLng('geo:48.85,2.35')).toEqual([2.35, 48.85])
    expect(parseLatLng('nada')).toBeUndefined()
  })

  it('tipos de deslocamento', () => {
    expect(activityToTransport('FLYING')).toBe('plane')
    expect(activityToTransport('in passenger vehicle')).toBe('car')
    expect(activityToTransport('IN_SUBWAY')).toBe('train')
    expect(activityToTransport('IN_FERRY')).toBe('boat')
    expect(activityToTransport('UNKNOWN_ACTIVITY_TYPE')).toBeNull()
  })

  it('Android', () => {
    const d = parseTimelineJson(androidFile)
    expect(d.format).toBe('android')
    expect(d.visits).toHaveLength(6)
    expect(d.moves).toHaveLength(2)
  })

  it('iPhone', () => {
    const d = parseTimelineJson([
      { startTime: day(1), endTime: day(2), visit: { hierarchyLevel: '0', topCandidate: { placeID: 'x', placeLocation: ios(SP) } } },
      { startTime: day(2), endTime: day(3), activity: { start: ios(SP), end: ios(RIO), distanceMeters: '360000', topCandidate: { type: 'in bus' } } },
    ])
    expect(d.format).toBe('ios')
    expect(d.visits[0].coord).toEqual([SP.lng, SP.lat])
    expect(d.moves[0].transport).toBe('bus')
  })

  it('Takeout antigo', () => {
    const d = parseTimelineJson({
      timelineObjects: [
        { placeVisit: { location: { latitudeE7: 489000000, longitudeE7: 23500000, name: 'Louvre' }, duration: { startTimestamp: day(1), endTimestamp: day(2) } } },
        { activitySegment: { startLocation: { latitudeE7: 489000000, longitudeE7: 23500000 }, endLocation: { latitudeE7: 419000000, longitudeE7: 125000000 }, duration: { startTimestamp: day(2), endTimestamp: day(3) }, activityType: 'FLYING', distance: 1100000 } },
      ],
    })
    expect(d.format).toBe('takeout')
    expect(d.visits[0].name).toBe('Louvre')
    expect(d.moves[0].transport).toBe('plane')
  })

  it('Records.json avisa que não é suportado', () => {
    expect(() => parseTimelineJson({ locations: [] })).toThrow(/Records/)
  })
})

describe('detecção de viagens', () => {
  const data = parseTimelineJson(androidFile)
  const home = clusterPlaces(data.visits)[0].coord

  it('acha a cidade de casa pelo tempo passado', () => {
    expect(home).toEqual([SP.lng, SP.lat])
  })

  it('separa as viagens e acha os transportes', () => {
    const trips = detectTrips(data, home)
    expect(trips).toHaveLength(2)
    const [europa, rio] = trips
    expect(europa.stops).toHaveLength(4) // casa, Paris, Roma, casa
    expect(europa.legs[0]).toBe('plane')
    expect(europa.legs[1]).toBe('train')
    expect(europa.legs[2]).toBe('plane') // sem registro: > 700 km vira avião
    expect(rio.legs[0]).toBe('car')
  })

  it('junta e divide', () => {
    const [a, b] = detectTrips(data, home)
    const m = mergeTrips(a, b, data.moves)
    expect(m.stops).toHaveLength(5) // casa, Paris, Roma, Rio, casa
    const [x, y] = splitTrip(m, 2)
    expect(x.stops).toHaveLength(3)
    expect(y.stops[0].coord).toEqual(x.stops[2].coord)
    expect(x.legs).toHaveLength(2)
    expect(y.legs).toHaveLength(2)
  })
})

describe('filtros da importação', () => {
  const day = 86_400_000
  const mk = (start: number, days: number, legs: ('plane' | 'car')[], away = 1) => ({
    stops: [
      { coord: [0, 0] as [number, number], start, end: start, isHome: true },
      ...Array.from({ length: away }, (_, i) => ({ coord: [1 + i, 1] as [number, number], start, end: start + days * day })),
      { coord: [0, 0] as [number, number], start: start + days * day, end: start + days * day, isHome: true },
    ],
    legs,
    start,
    end: start + days * day,
  })
  const a = mk(Date.UTC(2024, 5, 1), 5, ['plane', 'plane'], 3)
  const b = mk(Date.UTC(2026, 1, 1), 0.5, ['car', 'car'])

  it('filtra por ano, dias, paradas e transporte', async () => {
    const { passes, DEFAULT_FILTERS, yearsIn } = await import('../import/filters')
    expect(yearsIn([a, b]).map((y) => y.year)).toEqual([2026, 2024])
    expect(passes(a, DEFAULT_FILTERS) && passes(b, DEFAULT_FILTERS)).toBe(true)
    expect(passes(b, { ...DEFAULT_FILTERS, years: [2024] })).toBe(false)
    expect(passes(b, { ...DEFAULT_FILTERS, minDays: 1 })).toBe(false)
    expect(passes(a, { ...DEFAULT_FILTERS, transport: 'ground' })).toBe(false)
    expect(passes(b, { ...DEFAULT_FILTERS, transport: 'plane' })).toBe(false)
    expect(passes(b, { ...DEFAULT_FILTERS, minStops: 2 })).toBe(false)
  })
})
