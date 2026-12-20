import { getBlob } from '../storage/db'
import { galleryOf, type Trip } from '../model/types'
import type { MediaSource } from './overlay'

export const mediaKey = (stop: number, item: number) => `${stop}:${item}`

export interface LoadedMedia {
  /** Chave: mediaKey(parada, item). */
  sources: Map<string, MediaSource>
  dispose: () => void
}

/** Carrega as fotos e vídeos das paradas. Se um falhar, a parada segue sem mídia. */
export async function loadTripMedia(trip: Trip): Promise<LoadedMedia> {
  const sources = new Map<string, MediaSource>()
  const urls: string[] = []
  const jobs = trip.stops.flatMap((s, i) => galleryOf(s).map((m, j) => ({ m, key: mediaKey(i, j) })))
  await Promise.all(
    jobs.map(async ({ m, key }) => {
      try {
        const blob = await getBlob(m.blobId)
        if (!blob) return
        const url = URL.createObjectURL(blob)
        urls.push(url)
        if (m.kind === 'photo') {
          const img = new Image()
          img.src = url
          await img.decode()
          sources.set(key, { el: img, w: img.naturalWidth, h: img.naturalHeight })
        } else {
          const v = document.createElement('video')
          v.muted = true
          v.playsInline = true
          v.preload = 'auto'
          v.src = url
          await new Promise<void>((res, rej) => {
            v.onloadeddata = () => res()
            v.onerror = () => rej(new Error('video'))
          })
          sources.set(key, { el: v, w: v.videoWidth, h: v.videoHeight })
        }
      } catch {
        /* sem esta mídia: a parada segue com as outras */
      }
    }),
  )
  return {
    sources,
    dispose: () => {
      for (const s of sources.values()) if (s.el instanceof HTMLVideoElement) s.el.pause()
      urls.forEach((u) => URL.revokeObjectURL(u))
    },
  }
}

/** Posiciona um vídeo num instante exato (para a exportação quadro a quadro). */
export function seekVideo(v: HTMLVideoElement, time: number): Promise<void> {
  const target = Math.max(0, Math.min(time, (v.duration || time) - 0.05))
  if (Math.abs(v.currentTime - target) < 0.001) return Promise.resolve()
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, 1500)
    v.onseeked = () => {
      clearTimeout(timer)
      resolve()
    }
    v.currentTime = target
  })
}
