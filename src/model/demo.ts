import { emptyTrip, newId, type Stop, type Transport, type Trip } from './types'

/** Roteiro de exemplo para quem chega agora: picos do Sudeste brasileiro. */
export function demoTrip(title: string): Trip {
  const t = emptyTrip(title)
  const s = (name: string, detail: string, coord: [number, number], date: string, extra: Partial<Stop> = {}): Stop => ({
    id: newId(),
    name,
    detail,
    coord,
    date,
    ...extra,
  })
  t.stops = [
    s('São Paulo', 'São Paulo, Brasil', [-46.633, -23.55], '2026-07-03'),
    s('Pico dos Marins', 'São Paulo, Brasil', [-45.1239, -22.4983], '2026-07-04', { kind: 'mountain', altitude: 2420 }),
    s('Pico da Bandeira', 'Minas Gerais, Brasil', [-41.7914, -20.4346], '2026-07-07', { kind: 'mountain', altitude: 2892 }),
    s('Rio de Janeiro', 'Rio de Janeiro, Brasil', [-43.1729, -22.9068], '2026-07-10'),
    s('São Paulo', 'São Paulo, Brasil', [-46.633, -23.55], '2026-07-12'),
  ]
  const legs: Transport[] = ['car', 'car', 'car', 'plane']
  t.legs = legs.map((transport) => ({ transport }))
  return t
}
