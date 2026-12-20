import type { Trip } from '../model/types'
import { buildTimeline } from '../anim/timeline'
import { frameAt } from '../anim/frame'
import { drawOverlay, type OverlayEnv } from '../anim/overlay'
import { loadBrandImage, loadSprites } from '../anim/sprites'
import { mediaKey, loadTripMedia, seekVideo } from '../anim/media'
import { ensureFonts } from '../anim/fonts'
import { applyCamera, createMap, projector, renderNow, waitIdle } from '../map/stage'
import { MAP_STYLES } from '../map/styles'
import { renderMusic } from '../audio/music'
import { musicOf } from '../model/types'

export type Resolution = '720p' | '1080p' | '2k'
/** Sempre 30 fps (escolha do dono do app: arquivo menor e export mais rápido). */
export type Fps = 30

export interface ExportOptions {
  resolution: Resolution
  fps: Fps
  locale: string
  signal?: AbortSignal
  onProgress?: (fraction: number) => void
}

export interface ExportResult {
  blob: Blob
  ext: 'mp4' | 'webm'
  mode: 'webcodecs' | 'realtime'
}

/** Tamanho lógico (CSS) igual ao da prévia num celular: o enquadramento fica o mesmo em qualquer resolução. */
const LOGICAL = { '9:16': { w: 432, h: 768 }, '1:1': { w: 540, h: 540 } } as const

export function outputSize(trip: Trip, res: Resolution) {
  const short = res === '2k' ? 1440 : res === '720p' ? 720 : 1080
  return trip.style.aspect === '1:1' ? { W: short, H: short } : { W: short, H: Math.round((short * 16) / 9) }
}

export function hasWebCodecs(): boolean {
  return typeof window !== 'undefined' && 'VideoEncoder' in window && 'VideoFrame' in window
}

export function hasMediaRecorder(): boolean {
  return typeof window !== 'undefined' && 'MediaRecorder' in window && !!HTMLCanvasElement.prototype.captureStream
}

const ATTRIBUTION = '© OpenFreeMap © OpenMapTiles © OpenStreetMap'

function drawAttribution(ctx: CanvasRenderingContext2D, w: number, h: number, dark: boolean) {
  ctx.save()
  ctx.font = `500 ${Math.max(7, w / 70)}px Inter, sans-serif`
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.55)' : 'rgba(20,33,61,0.55)'
  ctx.textBaseline = 'bottom'
  ctx.fillText(ATTRIBUTION, w * 0.025, h - w * 0.02)
  ctx.restore()
}

export async function exportVideo(trip: Trip, o: ExportOptions): Promise<ExportResult> {
  const realtime = !hasWebCodecs()
  if (realtime && !hasMediaRecorder()) throw new Error('unsupported')
  const resolution: Resolution = realtime ? '1080p' : o.resolution
  const fps: Fps = realtime ? 30 : o.fps

  const logical = LOGICAL[trip.style.aspect]
  const { W, H } = outputSize(trip, resolution)
  const pr = W / logical.w
  const styleDef = MAP_STYLES[trip.style.map] ?? MAP_STYLES.light
  const tl = buildTimeline(trip, logical)

  await ensureFonts()
  const [sprites, media, watermark] = await Promise.all([
    loadSprites(trip.legs.map((l) => l.transport)),
    loadTripMedia(trip),
    loadBrandImage(styleDef.dark ? 'marca-dagua-branca' : 'marca-dagua-azul').catch(() => undefined),
  ])

  // Mapa fora da tela, no tamanho lógico, desenhado com pixelRatio para chegar na resolução final.
  const host = document.createElement('div')
  host.style.cssText = `position:fixed;left:-20000px;top:0;width:${logical.w}px;height:${logical.h}px;pointer-events:none;`
  document.body.appendChild(host)
  const first = frameAt(tl, 0)
  const map = createMap({
    container: host,
    styleUrl: styleDef.url,
    camera: first.camera,
    preserveDrawingBuffer: true,
    pixelRatio: pr,
    attribution: false,
    relief: trip.style.relief !== false,
  })

  const out = document.createElement('canvas')
  out.width = W
  out.height = H
  const ctx = out.getContext('2d')!

  const cleanup = () => {
    media.dispose()
    map.remove()
    host.remove()
  }

  const renderFrame = async (t: number, waitTiles: boolean) => {
    const st = frameAt(tl, t)
    applyCamera(map, st.camera)
    const slide = st.focus?.slide
    const focusSrc = slide ? media.sources.get(mediaKey(st.focus!.index, slide.item)) : undefined
    const jobs: Promise<void>[] = []
    if (waitTiles) jobs.push(renderNow(map, 6000).catch(() => waitIdle(map, 6000)))
    if (focusSrc?.el instanceof HTMLVideoElement) jobs.push(seekVideo(focusSrc.el, slide!.local))
    await Promise.all(jobs)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = styleDef.dark ? '#0d1630' : '#CFEAEC'
    ctx.fillRect(0, 0, W, H)
    ctx.drawImage(map.getCanvas(), 0, 0, W, H)
    ctx.setTransform(pr, 0, 0, pr, 0, 0)
    const env: OverlayEnv = {
      w: logical.w,
      h: logical.h,
      project: projector(map),
      sprites,
      watermark,
      media: media.sources,
      routeColor: trip.style.routeColor,
      dark: styleDef.dark,
      locale: o.locale,
      aiBy: trip.style.hideAiCredit ? undefined : trip.aiBy,
    }
    drawOverlay(ctx, tl, st, env)
    drawAttribution(ctx, logical.w, logical.h, styleDef.dark)
  }

  try {
    await new Promise<void>((resolve, reject) => {
      if (map.loaded()) return resolve()
      // Se algum serviço de mapa não responder, segue com o que já carregou em vez de falhar.
      const timer = setTimeout(() => (map.isStyleLoaded() ? resolve() : reject(new Error('map timeout'))), 20000)
      map.once('load', () => {
        clearTimeout(timer)
        resolve()
      })
    })
    const frames = Math.ceil(tl.duration * fps)
    if (!realtime) return await encodeWebCodecs()
    return await recordRealtime()

    async function encodeWebCodecs(): Promise<ExportResult> {
      const mb = await import('mediabunny')
      const ok = await mb.canEncodeVideo('avc', { width: W, height: H, frameRate: fps })
      if (!ok) throw new Error(`H.264 ${W}×${H} ${fps} fps`)
      const target = new mb.BufferTarget()
      const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target })
      const source = new mb.CanvasSource(out, {
        codec: 'avc',
        quality: mb.QUALITY_HIGH,
        keyFrameInterval: 1,
        latencyMode: 'quality',
      } as ConstructorParameters<typeof mb.CanvasSource>[1])
      output.addVideoTrack(source, { frameRate: fps })
      // Música de fundo: AAC (ou Opus) na mesma faixa de tempo do vídeo.
      const music = await renderMusic(musicOf(trip.style), frames / fps, 48000).catch(() => null)
      let audio: InstanceType<typeof mb.AudioBufferSource> | null = null
      if (music) {
        const codec = (await mb.canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000 }))
          ? 'aac'
          : (await mb.canEncodeAudio('opus', { numberOfChannels: 2, sampleRate: 48000 }))
            ? 'opus'
            : null
        if (codec) {
          audio = new mb.AudioBufferSource({ codec, quality: mb.QUALITY_HIGH })
          output.addAudioTrack(audio)
        }
      }
      await output.start()
      if (audio && music) {
        await audio.add(music)
        audio.close()
      }
      for (let i = 0; i < frames; i++) {
        if (o.signal?.aborted) {
          await output.cancel()
          throw new DOMException('aborted', 'AbortError')
        }
        await renderFrame(i / fps, true)
        await source.add(i / fps, 1 / fps)
        o.onProgress?.((i + 1) / frames)
      }
      source.close()
      await output.finalize()
      if (!target.buffer) throw new Error('empty output')
      return { blob: new Blob([target.buffer], { type: 'video/mp4' }), ext: 'mp4', mode: 'webcodecs' }
    }

    async function recordRealtime(): Promise<ExportResult> {
      // Reserva: grava o canvas em tempo real. Pré-carrega a rota passando por ela uma vez.
      const types = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
      const mime = types.find((m) => MediaRecorder.isTypeSupported(m)) ?? ''
      const stream = out.captureStream(fps)
      const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: 10_000_000 })
      const chunks: Blob[] = []
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
      const stopped = new Promise<void>((r) => (rec.onstop = () => r()))
      for (let t = 0; t < tl.duration; t += 0.5) {
        if (o.signal?.aborted) throw new DOMException('aborted', 'AbortError')
        await renderFrame(t, true)
        o.onProgress?.((t / tl.duration) * 0.3)
      }
      rec.start(250)
      const start = performance.now()
      await new Promise<void>((resolve, reject) => {
        const step = async () => {
          if (o.signal?.aborted) {
            rec.stop()
            return reject(new DOMException('aborted', 'AbortError'))
          }
          const t = (performance.now() - start) / 1000
          if (t > tl.duration) return resolve()
          await renderFrame(t, false)
          o.onProgress?.(0.3 + 0.7 * (t / tl.duration))
          requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      })
      rec.stop()
      await stopped
      const type = rec.mimeType || mime || 'video/webm'
      return { blob: new Blob(chunks, { type }), ext: type.includes('mp4') ? 'mp4' : 'webm', mode: 'realtime' }
    }
  } finally {
    cleanup()
  }
}
