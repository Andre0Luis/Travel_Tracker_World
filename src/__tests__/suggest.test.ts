import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { matchCities, mergePlaces, normalize, parseCities } from '../geo/suggest'

const cities = parseCities(readFileSync('public/data/cities.tsv', 'utf8'))

describe('busca ao digitar (cidades locais)', () => {
  it('carrega as cidades', () => expect(cities.length).toBeGreaterThan(40000))
  it('ignora acentos e hífens', () => expect(normalize('Embu-Guaçu')).toBe('embu guacu'))
  it('acha com poucas letras, maiores primeiro', () => {
    expect(matchCities(cities, 'sao pa', 'pt-BR')[0].name).toBe('São Paulo')
    expect(matchCities(cities, 'embu gu', 'pt-BR')[0].name).toBe('Embu Guaçu')
    expect(matchCities(cities, 'panaja', 'pt-BR')[0].detail).toBe('Guatemala')
  })
  it('não repete o mesmo lugar', () => {
    const a = { name: 'Curitiba', coord: [-49.27, -25.43] as [number, number] }
    expect(mergePlaces([a], [{ ...a, coord: [-49.2, -25.4] }]).length).toBe(1)
  })
})
