import { afterEach, describe, expect, it, vi } from 'vitest'
import { searchPlaces, SearchNeedsSubmit, reversePlace } from '../geo/search'

afterEach(() => vi.unstubAllGlobals())

describe('busca com reserva', () => {
  it('Photon fora do ar: digitando pede Enter, com Enter usa o Nominatim', async () => {
    const calls: string[] = []
    vi.stubGlobal('fetch', async (u: URL | string) => {
      const url = String(u)
      calls.push(url)
      if (url.includes('photon')) throw new TypeError('Failed to fetch')
      if (url.includes('/reverse'))
        return new Response(JSON.stringify({ lat: '-25.4', lon: '-49.2', name: 'x', address: { city: 'Curitiba', state: 'Paraná', country: 'Brasil' } }))
      return new Response(
        JSON.stringify([
          { lat: '-25.2486', lon: '-48.8108', name: 'Pico Paraná', category: 'natural', type: 'peak', addresstype: 'peak', address: { state: 'Paraná', country: 'Brasil' } },
          { lat: '-25.4', lon: '-49.2', name: 'Loja Paraná', category: 'shop', type: 'mall', addresstype: 'shop', address: {} },
          { lat: '-24.5', lon: '-51.6', name: 'Paraná', category: 'boundary', type: 'administrative', addresstype: 'state', address: { country: 'Brasil' } },
        ]),
      )
    })
    await expect(searchPlaces('pico parana', 'pt-BR', undefined, { typing: true })).rejects.toBeInstanceOf(SearchNeedsSubmit)
    const r = await searchPlaces('pico parana', 'pt-BR')
    expect(r.map((p) => p.name)).toEqual(['Pico Paraná', 'Paraná'])
    expect(r[0].kind).toBe('mountain')
    expect(r[0].coord).toEqual([-48.8108, -25.2486])
    expect(calls.some((c) => c.includes('nominatim.openstreetmap.org/search'))).toBe(true)
    const rev = await reversePlace([-49.2, -25.4], 'pt-BR')
    expect(rev?.name).toBe('Curitiba')
  }, 15000)
})
