import { galleryOf, newId, type StopMedia, type Trip } from './types'
import { putBlob } from '../storage/db'

/**
 * Fotos e vídeo do roteiro de exemplo (ilustrações feitas para o app, em public/demo).
 * Mostram o que acontece em cada parada: a foto ou o vídeo aparece antes de seguir viagem.
 */
const MEDIA: { stop: string; file: string; kind: 'photo' | 'video'; mime: string; width: number; height: number; duration?: number; note: string }[] = [
  { stop: 'Pedra da Gávea', file: 'gavea.jpg', kind: 'photo', mime: 'image/jpeg', width: 1080, height: 1350, note: 'gavea' },
  { stop: 'Pico Paraná', file: 'parana.jpg', kind: 'photo', mime: 'image/jpeg', width: 1080, height: 1350, note: 'parana' },
  { stop: 'Volcán de Fuego', file: 'fuego.mp4', kind: 'video', mime: 'video/mp4', width: 720, height: 900, duration: 6, note: 'fuego' },
  { stop: 'Tikal', file: 'tikal.jpg', kind: 'photo', mime: 'image/jpeg', width: 1080, height: 1350, note: 'tikal' },
  { stop: 'San Juan La Laguna', file: 'atitlan.jpg', kind: 'photo', mime: 'image/jpeg', width: 1080, height: 1350, note: 'atitlan' },
]

export const DEMO_NOTE_KEYS = MEDIA.map((m) => m.note)

/** Coloca as fotos e o vídeo nas paradas do exemplo (só na primeira vez que cada parada aparece). */
export async function attachDemoMedia(trip: Trip, notes: Record<string, string>): Promise<Trip> {
  const stops = [...trip.stops]
  for (const m of MEDIA) {
    const i = stops.findIndex((s) => s.name === m.stop)
    if (i < 0 || galleryOf(stops[i]).length) continue
    try {
      const res = await fetch(new URL(`demo/${m.file}`, document.baseURI))
      if (!res.ok) continue
      const blob = await res.blob()
      const blobId = newId()
      await putBlob(blobId, new Blob([blob], { type: m.mime }))
      const media: StopMedia = { blobId, kind: m.kind, mime: m.mime, width: m.width, height: m.height, takenAt: stops[i].date, ...(m.duration ? { duration: m.duration } : {}) }
      stops[i] = { ...stops[i], gallery: [media], note: stops[i].note ?? notes[m.note] }
    } catch {
      // Sem rede: o exemplo continua funcionando, só sem essa mídia.
    }
  }
  return { ...trip, stops }
}
