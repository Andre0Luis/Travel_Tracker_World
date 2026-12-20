import { cleanAiName } from './sanitize'
import { TRANSPORTS, type LngLat, type Transport } from './types'

/**
 * "Link mágico": qualquer assistente (ChatGPT, Gemini, Claude...) monta uma
 * viagem num link, sem integração nenhuma. Formato (no hash):
 *
 *   #/criar?titulo=Minha%20viagem&p=Lisboa@38.72,-9.14&p=Porto~train&p=Pico%20Paraná^1877~car
 *
 * - p: uma parada por parâmetro, na ordem.
 * - @lat,lng: coordenadas (opcional; sem elas o app procura o nome).
 * - ~transporte: como chegou nesta parada (plane, car, van, train, bus, boat, bike, walk).
 * - ^ ou ^altitude: é montanha (altitude em metros, opcional).
 * - d=AAAA-MM-DD depois de # na parada: data (ex.: p=Tikal#2026-06-14).
 */
export interface LinkStop {
  name: string
  coord?: LngLat
  transport?: Transport
  mountain?: boolean
  altitude?: number
  date?: string
}

export interface LinkTrip {
  title: string
  stops: LinkStop[]
  /** IA que montou o link (?ia=Muse). */
  ai?: string
}

export const MAX_LINK_STOPS = 60

export function parseMagicLink(query: string): LinkTrip | null {
  let params: URLSearchParams
  try {
    params = new URLSearchParams(query)
  } catch {
    return null
  }
  const title = (params.get('titulo') ?? params.get('title') ?? '').trim().slice(0, 120)
  const stops: LinkStop[] = []
  for (const raw of params.getAll('p').slice(0, MAX_LINK_STOPS)) {
    let s = raw.trim()
    const out: LinkStop = { name: '' }
    const date = s.match(/#(\d{4}-\d{2}-\d{2})$/)
    if (date) {
      out.date = date[1]
      s = s.slice(0, date.index)
    }
    const tr = s.match(/~([a-z]+)$/i)
    if (tr) {
      const t = tr[1].toLowerCase() as Transport
      if (TRANSPORTS.includes(t)) out.transport = t
      s = s.slice(0, tr.index)
    }
    const peak = s.match(/\^(\d{1,4})?$/)
    if (peak) {
      out.mountain = true
      if (peak[1]) out.altitude = Math.min(9000, Number(peak[1]))
      s = s.slice(0, peak.index)
    }
    const at = s.match(/@(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)$/)
    if (at) {
      const lat = Number(at[1])
      const lng = Number(at[2])
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) out.coord = [lng, lat]
      s = s.slice(0, at.index)
    }
    // Nome: só texto simples, sem marcação.
    out.name = s.replace(/[<>{}\\]/g, '').trim().slice(0, 80)
    if (out.name) stops.push(out)
  }
  if (!stops.length) return null
  const ai = cleanAiName(params.get('ia') ?? params.get('ai'))
  return { title, stops, ...(ai ? { ai } : {}) }
}

/** Monta o link de volta (para o botão de copiar um exemplo). */
export function buildMagicLink(base: string, trip: LinkTrip): string {
  const p = new URLSearchParams()
  if (trip.title) p.set('titulo', trip.title)
  for (const s of trip.stops) {
    let v = s.name
    if (s.coord) v += `@${s.coord[1].toFixed(4)},${s.coord[0].toFixed(4)}`
    if (s.mountain) v += '^' + (s.altitude ?? '')
    if (s.transport) v += '~' + s.transport
    if (s.date) v += '#' + s.date
    p.append('p', v)
  }
  return `${base}#/criar?${p.toString()}`
}
