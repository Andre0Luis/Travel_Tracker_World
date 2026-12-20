import type { Place } from './search'

/**
 * Sugestões enquanto a pessoa digita.
 * 1. Cidades locais (GeoNames, 5 mil habitantes ou mais), carregadas uma vez e buscadas no próprio aparelho: resposta na hora.
 * 2. Wikidata (feito para autocompletar), que traz montanhas, vulcões e lugares menores. Só o texto digitado sai do aparelho.
 */

interface City {
  name: string
  norm: string
  cc: string
  coord: [number, number]
  pop: number
}

let citiesPromise: Promise<City[]> | undefined

export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[-'’.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function parseCities(tsv: string): City[] {
  const out: City[] = []
  for (const line of tsv.split('\n')) {
    const [name, cc, lng, lat, pop] = line.split('\t')
    if (!name || !lat) continue
    out.push({ name, norm: normalize(name), cc, coord: [Number(lng), Number(lat)], pop: Number(pop) })
  }
  return out
}

export function loadCities(): Promise<City[]> {
  citiesPromise ??= fetch(new URL('data/cities.tsv', document.baseURI))
    .then((r) => (r.ok ? r.text() : ''))
    .then(parseCities)
    .catch(() => {
      citiesPromise = undefined
      return []
    })
  return citiesPromise
}

let regionNames: Intl.DisplayNames | undefined
let regionLocale = ''
function countryName(cc: string, locale: string): string {
  try {
    if (!regionNames || regionLocale !== locale) {
      regionNames = new Intl.DisplayNames([locale], { type: 'region' })
      regionLocale = locale
    }
    return regionNames.of(cc) ?? cc
  } catch {
    return cc
  }
}

/** Busca nas cidades locais: primeiro quem começa com o texto, depois quem tem uma palavra que começa com ele; maiores primeiro. */
export function matchCities(cities: City[], q: string, locale: string, limit = 5): Place[] {
  const n = normalize(q)
  if (n.length < 2) return []
  const starts: City[] = []
  const words: City[] = []
  for (const c of cities) {
    if (c.norm.startsWith(n)) starts.push(c)
    else if (words.length < limit && c.norm.includes(' ' + n)) words.push(c)
    if (starts.length >= limit) break
  }
  return [...starts, ...words].slice(0, limit).map((c) => ({ name: c.name, detail: countryName(c.cc, locale), coord: c.coord }))
}

export async function localSuggest(q: string, locale: string): Promise<Place[]> {
  return matchCities(await loadCities(), q, locale)
}

const WIKIDATA = 'https://www.wikidata.org/w/api.php'
const MOUNTAIN_RE = /\b(mountain|montanha|monta[ñn]a|peak|pico|volcano|vulc[aã]o|volc[aá]n|cerro|serra|sierra|summit|cume|cumbre|morro|massif|maci[cç]o|stratovolcano|estratovulc)/i

interface WdSearch {
  search?: { id: string; label?: string; description?: string }[]
}
interface WdCoords {
  query?: { pages?: Record<string, { title: string; coordinates?: { lat: number; lon: number }[] }> }
}

/** Lugares do Wikidata com coordenadas (montanhas viram paradas do tipo montanha). */
export async function wikidataSuggest(q: string, locale: string, signal?: AbortSignal): Promise<Place[]> {
  const lang = locale.slice(0, 2)
  const s = new URL(WIKIDATA)
  for (const [k, v] of Object.entries({ action: 'wbsearchentities', type: 'item', limit: '10', language: lang, uselang: lang, search: q, format: 'json', origin: '*' }))
    s.searchParams.set(k, v)
  const found = ((await fetch(s, { signal }).then((r) => r.json())) as WdSearch).search ?? []
  if (!found.length) return []
  const c = new URL(WIKIDATA)
  for (const [k, v] of Object.entries({ action: 'query', prop: 'coordinates', titles: found.map((f) => f.id).join('|'), format: 'json', origin: '*' }))
    c.searchParams.set(k, v)
  const pages = Object.values(((await fetch(c, { signal }).then((r) => r.json())) as WdCoords).query?.pages ?? {})
  const coords = new Map(pages.filter((p) => p.coordinates?.[0]).map((p) => [p.title, p.coordinates![0]]))
  const out: Place[] = []
  for (const f of found) {
    const at = coords.get(f.id)
    if (!at || !f.label) continue
    const mountain = MOUNTAIN_RE.test(f.description ?? '')
    out.push({ name: f.label, detail: f.description, coord: [at.lon, at.lat], ...(mountain ? { kind: 'mountain' as const } : {}) })
  }
  return out
}

/** Junta listas sem repetir o mesmo lugar (mesmo nome a menos de ~15 km). */
export function mergePlaces(...lists: Place[][]): Place[] {
  const out: Place[] = []
  for (const list of lists)
    for (const p of list) {
      const n = normalize(p.name)
      const dup = out.some((o) => normalize(o.name) === n && Math.abs(o.coord[0] - p.coord[0]) < 0.15 && Math.abs(o.coord[1] - p.coord[1]) < 0.15)
      if (!dup) out.push(p)
    }
  return out
}
