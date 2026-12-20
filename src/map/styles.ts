import type { MapStyleId } from '../model/types'

// OpenFreeMap: sem chave, sem limite, uso comercial liberado.
// Trocar de provedor depois é só mudar estas URLs (todos falam o formato do MapLibre).
const BASE = 'https://tiles.openfreemap.org/styles/'

export const MAP_STYLES: Record<MapStyleId, { url: string; dark: boolean }> = {
  light: { url: BASE + 'positron', dark: false },
  dark: { url: BASE + 'dark', dark: true },
  colorful: { url: BASE + 'liberty', dark: false },
}

/** Se um estilo falhar, o app cai para este em vez de ficar sem mapa. */
export const FALLBACK_STYLE = BASE + 'liberty'

export const MAP_STYLE_IDS = Object.keys(MAP_STYLES) as MapStyleId[]
