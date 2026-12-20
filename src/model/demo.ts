import { emptyTrip, newId, type Stop, type Transport, type Trip } from './types'

/** Id fixo: o exemplo não se duplica e dá para saber se já existe. */
export const DEMO_ID = 'exemplo-montanhas-guatemala'

/**
 * Roteiro de exemplo (e tutorial do primeiro acesso): uma temporada de
 * montanhas saindo de Embu-Guaçu, com uma ida à Guatemala no meio.
 * Mostra carro e van seguindo a estrada, ônibus, avião, barco no Lago Atitlán
 * e paradas de montanha.
 */
export function demoTrip(title: string): Trip {
  const t = emptyTrip(title)
  t.id = DEMO_ID
  const home = (date: string): Stop => s('Embu-Guaçu', 'São Paulo, Brasil', [-46.811, -23.832], date)
  function s(name: string, detail: string, coord: [number, number], date: string, extra: Partial<Stop> = {}): Stop {
    return { id: newId(), name, detail, coord, date, ...extra }
  }
  const peak = { kind: 'mountain' as const }
  t.stops = [
    home('2026-03-06'),
    s('Pedra da Gávea', 'Rio de Janeiro, Brasil', [-43.284, -22.998], '2026-03-07', { ...peak, altitude: 844 }),
    home('2026-03-08'),
    s('Pico Paraná', 'Paraná, Brasil', [-48.809, -25.251], '2026-04-18', { ...peak, altitude: 1877 }),
    home('2026-04-19'),
    s('Antigua Guatemala', 'Sacatepéquez, Guatemala', [-90.733, 14.557], '2026-06-10'),
    s('Volcán de Fuego', 'Guatemala', [-90.88, 14.473], '2026-06-11', { ...peak, altitude: 3763 }),
    s('Antigua Guatemala', 'Sacatepéquez, Guatemala', [-90.733, 14.557], '2026-06-12'),
    s('Tikal', 'Petén, Guatemala', [-89.623, 17.222], '2026-06-14'),
    s('Cidade da Guatemala', 'Guatemala', [-90.507, 14.634], '2026-06-17'),
    s('Panajachel', 'Lago Atitlán, Guatemala', [-91.159, 14.741], '2026-06-18'),
    s('San Juan La Laguna', 'Lago Atitlán, Guatemala', [-91.288, 14.695], '2026-06-19'),
    s('Panajachel', 'Lago Atitlán, Guatemala', [-91.159, 14.741], '2026-06-19'),
    s('Cidade da Guatemala', 'Guatemala', [-90.507, 14.634], '2026-06-20'),
    home('2026-06-21'),
    s('Pico Paraná', 'Paraná, Brasil', [-48.809, -25.251], '2026-08-22', { ...peak, altitude: 1877 }),
    home('2026-08-23'),
    s('Pico do Lopo', 'Extrema, Minas Gerais, Brasil', [-46.383, -22.876], '2026-09-12', peak),
    home('2026-09-12'),
    s('Santo Antônio do Pinhal', 'São Paulo, Brasil', [-45.663, -22.827], '2026-10-10'),
    home('2026-10-11'),
  ]
  const legs: Transport[] = ['car', 'car', 'car', 'car', 'plane', 'van', 'van', 'bus', 'bus', 'van', 'boat', 'boat', 'van', 'plane', 'car', 'car', 'car', 'car', 'car', 'car']
  t.legs = legs.map((transport) => ({ transport }))
  return t
}
