import type { StyleSpecification } from 'maplibre-gl'
import type { MapStyleId } from '../model/types'

// OpenFreeMap: sem chave, sem limite, uso comercial liberado.
// Trocar de provedor depois é só mudar estas URLs (todos falam o formato do MapLibre).
const BASE = 'https://tiles.openfreemap.org/styles/'

/**
 * Satélite: Sentinel-2 cloudless 2016 da EOX (licença CC BY 4.0, uso comercial
 * permitido com atribuição). Os nomes de países e cidades vêm do OpenFreeMap.
 */
export const SATELLITE_TILES = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'

const satellite: StyleSpecification = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    sat: {
      type: 'raster',
      tiles: [SATELLITE_TILES],
      tileSize: 256,
      maxzoom: 13,
      attribution:
        '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless 2016</a> by EOX IT Services GmbH (modified Copernicus Sentinel data 2016)',
    },
    omt: {
      type: 'vector',
      url: 'https://tiles.openfreemap.org/planet',
    },
  },
  layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': '#0b1d2a' } },
    { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-saturation': 0.05, 'raster-contrast': 0.06 } },
    {
      id: 'country-label',
      type: 'symbol',
      source: 'omt',
      'source-layer': 'place',
      filter: ['==', ['get', 'class'], 'country'],
      layout: { 'text-field': ['coalesce', ['get', 'name:latin'], ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-transform': 'uppercase', 'text-letter-spacing': 0.08 },
      paint: { 'text-color': '#ffffff', 'text-halo-color': 'rgba(0,0,0,0.65)', 'text-halo-width': 1.4 },
    },
    {
      id: 'city-label',
      type: 'symbol',
      source: 'omt',
      'source-layer': 'place',
      minzoom: 5,
      filter: ['in', ['get', 'class'], ['literal', ['city', 'town']]],
      layout: { 'text-field': ['coalesce', ['get', 'name:latin'], ['get', 'name']], 'text-font': ['Noto Sans Regular'], 'text-size': 12 },
      paint: { 'text-color': '#ffffff', 'text-halo-color': 'rgba(0,0,0,0.7)', 'text-halo-width': 1.2 },
    },
  ],
}

export const MAP_STYLES: Record<MapStyleId, { url: string | StyleSpecification; dark: boolean }> = {
  light: { url: BASE + 'positron', dark: false },
  dark: { url: BASE + 'dark', dark: true },
  colorful: { url: BASE + 'liberty', dark: false },
  satellite: { url: satellite, dark: true },
}

/** Se um estilo falhar, o app cai para este em vez de ficar sem mapa. */
export const FALLBACK_STYLE = BASE + 'liberty'

export const MAP_STYLE_IDS = Object.keys(MAP_STYLES) as MapStyleId[]
