import { Map as MLMap, setWorkerUrl, type StyleSpecification } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Camera } from '../anim/frame'
import type { LngLat } from '../model/types'
import { FALLBACK_STYLE } from './styles'

// O worker do MapLibre 6 é um arquivo separado; o Vite copia e dá a URL final.
setWorkerUrl(workerUrl)

export interface StageOptions {
  container: HTMLElement
  styleUrl: string | StyleSpecification
  camera: Camera
  interactive?: boolean
  /** Necessário para copiar o canvas do mapa quadro a quadro na exportação. */
  preserveDrawingBuffer?: boolean
  pixelRatio?: number
  attribution?: boolean
  /** Sombra de relevo e terreno 3D (dados de altitude abertos da AWS). */
  relief?: boolean
}

/** Cria um mapa MapLibre que cai para o estilo reserva se o escolhido falhar. */
export function createMap(o: StageOptions): MLMap {
  const map = new MLMap({
    container: o.container,
    style: o.styleUrl,
    center: o.camera.center,
    zoom: o.camera.zoom,
    interactive: o.interactive ?? false,
    attributionControl: o.attribution === false ? false : { compact: true },
    fadeDuration: 0,
    pixelRatio: o.pixelRatio,
    canvasContextAttributes: { preserveDrawingBuffer: o.preserveDrawingBuffer ?? false, antialias: true },
    maxPitch: 70,
  })
  if (o.relief) map.on('style.load', () => addRelief(map))
  // Atribuição recolhida (o "i" continua visível) para não cobrir a prévia.
  map.once('load', () => o.container.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'))
  let fellBack = false
  map.on('error', (e: unknown) => {
    const msg = String((e as { error?: Error }).error?.message ?? '')
    if (!fellBack && !map.isStyleLoaded() && o.styleUrl !== FALLBACK_STYLE && /style|fetch|load/i.test(msg)) {
      fellBack = true
      map.setStyle(FALLBACK_STYLE)
    }
  })
  return map
}

export function applyCamera(map: MLMap, cam: Camera) {
  map.jumpTo({ center: cam.center, zoom: cam.zoom, bearing: cam.bearing ?? 0, pitch: cam.pitch ?? 0 })
}

/** Projeta para a tela usando a cópia do mundo mais próxima do centro atual. */
export function projector(map: MLMap): (ll: LngLat) => { x: number; y: number } {
  const c = map.getCenter().lng
  return ([lng, lat]) => {
    const adj = lng + 360 * Math.round((c - lng) / 360)
    const p = map.project([adj, lat])
    return { x: p.x, y: p.y }
  }
}

/** Espera o mapa terminar de desenhar (tiles carregados), com limite de tempo. */
export function waitIdle(map: MLMap, timeoutMs = 4000): Promise<void> {
  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(finish, timeoutMs)
    // Depois de um jumpTo o mapa desenha de novo e dispara 'idle' quando nada mais está carregando.
    map.once('idle', finish)
    map.triggerRepaint()
  })
}

/**
 * Terrain Tiles (Mapzen/Linux Foundation) no AWS Open Data: altitude do mundo
 * inteiro, grátis e sem chave. Formato "terrarium".
 */
export const DEM_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'

export function addRelief(map: MLMap) {
  if (map.getSource('ttw-dem')) return
  const dem = { type: 'raster-dem' as const, tiles: [DEM_TILES], tileSize: 256, encoding: 'terrarium' as const, maxzoom: 15 }
  map.addSource('ttw-dem', dem)
  map.addSource('ttw-dem-3d', dem)
  // Sombra logo abaixo dos nomes e estradas, para os picos saltarem aos olhos.
  const layers = map.getStyle().layers ?? []
  const before = layers.find((l) => l.type === 'symbol' || /road|transportation|highway/.test(l.id))?.id
  map.addLayer(
    {
      id: 'ttw-hillshade',
      type: 'hillshade',
      source: 'ttw-dem',
      paint: {
        'hillshade-exaggeration': 0.6,
        'hillshade-shadow-color': '#2a3550',
        'hillshade-highlight-color': '#ffffff',
        'hillshade-accent-color': '#5b4a3a',
        'hillshade-illumination-direction': 315,
      },
    },
    before,
  )
  map.setTerrain({ source: 'ttw-dem-3d', exaggeration: 1.5 })
}
