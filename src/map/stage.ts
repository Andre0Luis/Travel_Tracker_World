import { Map as MLMap, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Camera } from '../anim/frame'
import type { LngLat } from '../model/types'
import { FALLBACK_STYLE } from './styles'

// O worker do MapLibre 6 é um arquivo separado; o Vite copia e dá a URL final.
setWorkerUrl(workerUrl)

export interface StageOptions {
  container: HTMLElement
  styleUrl: string
  camera: Camera
  interactive?: boolean
  /** Necessário para copiar o canvas do mapa quadro a quadro na exportação. */
  preserveDrawingBuffer?: boolean
  pixelRatio?: number
  attribution?: boolean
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
  })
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
  map.jumpTo({ center: cam.center, zoom: cam.zoom, bearing: 0, pitch: 0 })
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
