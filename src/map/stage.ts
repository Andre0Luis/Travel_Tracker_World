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
/**
 * Espera sem depender do requestAnimationFrame nem dos timers da aba (que o navegador
 * congela quando a aba vai para segundo plano): um worker conta o tempo.
 */
let timerWorker: Worker | null = null
let timerSeq = 0
const timerWaiters = new Map<number, () => void>()
export function backgroundSleep(ms: number): Promise<void> {
  try {
    if (!timerWorker) {
      const src = 'onmessage=e=>setTimeout(()=>postMessage(e.data[0]),e.data[1])'
      timerWorker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })))
      timerWorker.onmessage = (e: MessageEvent<number>) => {
        timerWaiters.get(e.data)?.()
        timerWaiters.delete(e.data)
      }
    }
    const id = ++timerSeq
    return new Promise((r) => {
      timerWaiters.set(id, r)
      timerWorker!.postMessage([id, ms])
    })
  } catch {
    return new Promise((r) => setTimeout(r, ms))
  }
}

/**
 * Desenha o quadro na hora (sem esperar o próximo quadro da tela). Se faltar algum
 * pedaço do mapa, espera chegar e desenha de novo. Mais rápido e funciona com a aba
 * em segundo plano.
 */
export async function renderNow(map: MLMap, timeoutMs = 6000): Promise<void> {
  const t0 = performance.now()
  map.redraw()
  while (!map.areTilesLoaded() && performance.now() - t0 < timeoutMs) {
    await backgroundSleep(40)
    map.redraw()
  }
  if (performance.now() - t0 > 40) map.redraw()
}

/**
 * Espera o mapa ficar pronto para o primeiro quadro. Com a aba em segundo plano o
 * navegador para de desenhar sozinho e o evento 'load' nunca chega, então desenhamos
 * na mão até o estilo e os pedaços do mapa chegarem.
 */
export async function waitMapReady(map: MLMap, timeoutMs = 20000): Promise<void> {
  const t0 = performance.now()
  const styleReady = () => Boolean((map as unknown as { style?: { _loaded?: boolean } }).style?._loaded)
  while (!map.loaded() && performance.now() - t0 < timeoutMs) {
    if (styleReady()) {
      try {
        map.redraw()
      } catch {
        /* ainda montando */
      }
      if (map.areTilesLoaded() && map.isStyleLoaded()) return
    }
    await backgroundSleep(100)
  }
  if (!map.loaded() && !styleReady()) throw new Error('map timeout')
}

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
