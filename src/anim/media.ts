import { getBlob } from '../storage/db'
import type { Trip } from '../model/types'
import type { MediaSource } from './overlay'

export interface LoadedMedia {
  sources: Map<number, MediaSource>
  dispose: () => void
}

/** Carrega as fotos e vídeos das paradas. Se um falhar, a parada segue sem mídia. */
export async function loadTripMedia(trip: Trip): Promise<LoadedMedia> {
  const sources = new Map<number, MediaSource>()
  const urls: string[] = []
  await Promise.all(
    trip.stops.map(async (s, i) => {
      if (!s.media) return
      try {
        const blob = await getBlob(s.media.blobId)
        if (!blob) return
        const url = URL.createObjectURL(blob)
        urls.push(url)
        if (s.media.kind === 'photo') {
          const img = new Image()
          img.src = url
          await img.decode()
          sources.set(i, { el: img, w: img.naturalWidth, h: img.naturalHeight })
        } else {
          const v = document.createElement('video')
          v.muted = true
          v.playsInline = true
          v.preload = 'auto'
          v.crossOrigin = 'anonymous'
          v.src = url
          await new Promise<void>((res, rej) => {
            v.onloadeddata = () => res()
            v.onerror = () => rej(new Error('video'))
          })
          sources.set(i, { el: v, w: v.videoWidth, h: v.videoHeight })
        }
      } catch {
        /* sem mídia nesta parada */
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
