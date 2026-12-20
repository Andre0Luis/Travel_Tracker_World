import { MEDIA_MAX } from '../anim/timeline'
import { newId, type StopMedia } from '../model/types'
import { putBlob } from './db'

export interface IngestResult {
  media: StopMedia
  /** O vídeo passou de 10 s e foi cortado. */
  trimmed: boolean
}

const isoDate = (d: Date | undefined | null) =>
  d && !Number.isNaN(d.getTime()) ? new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) : undefined

async function photoDate(file: File): Promise<string | undefined> {
  try {
    const exifr = await import('exifr')
    const tags = (await exifr.parse(file, ['DateTimeOriginal', 'CreateDate'])) as
      | { DateTimeOriginal?: Date; CreateDate?: Date }
      | undefined
    return isoDate(tags?.DateTimeOriginal ?? tags?.CreateDate)
  } catch {
    return undefined
  }
}

async function shrinkPhoto(file: File, max = 1600): Promise<{ blob: Blob; w: number; h: number }> {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * k)
  const h = Math.round(bmp.height * k)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.88))
  return { blob: blob ?? file, w, h }
}

function videoInfo(blob: Blob): Promise<{ duration: number; w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video')
    const url = URL.createObjectURL(blob)
    v.preload = 'metadata'
    v.muted = true
    v.onloadedmetadata = () => {
      resolve({ duration: v.duration, w: v.videoWidth, h: v.videoHeight })
      URL.revokeObjectURL(url)
    }
    v.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('video'))
    }
    v.src = url
  })
}

/** Reduz para 720p, corta em 10 s e tira o áudio. Se o navegador não conseguir, guarda o original. */
async function shrinkVideo(file: File): Promise<{ blob: Blob; creation?: Date }> {
  const mb = await import('mediabunny')
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS })
  let creation: Date | undefined
  try {
    const tags = await input.getMetadataTags()
    creation = tags.creationTime ?? tags.date ?? undefined
  } catch {
    /* sem metadados */
  }
  try {
    const target = new mb.BufferTarget()
    const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target })
    const conv = await mb.Conversion.init({
      input,
      output,
      video: (track) => {
        const short = Math.min(track.displayWidth, track.displayHeight)
        if (short <= 720) return { codec: 'avc' }
        const k = 720 / short
        return { width: Math.round((track.displayWidth * k) / 2) * 2, height: Math.round((track.displayHeight * k) / 2) * 2, fit: 'fill', codec: 'avc' }
      },
      audio: { discard: true },
      trim: { start: 0, end: MEDIA_MAX },
    })
    if (!conv.isValid) throw new Error('conversion')
    await conv.execute()
    if (!target.buffer) throw new Error('empty')
    return { blob: new Blob([target.buffer], { type: 'video/mp4' }), creation }
  } catch {
    return { blob: file, creation }
  }
}

/** Fotos e vídeos acima disso são recusados antes de qualquer leitura. */
export const MAX_MEDIA_BYTES = 2 * 1024 * 1024 * 1024

export async function ingestMedia(file: File): Promise<IngestResult> {
  if (file.size > MAX_MEDIA_BYTES) throw new Error('file too large')
  if (!/^(image|video)\//.test(file.type)) throw new Error('not a photo or video')
  const blobId = newId()
  if (file.type.startsWith('image/')) {
    const [date, shrunk] = await Promise.all([photoDate(file), shrinkPhoto(file)])
    await putBlob(blobId, shrunk.blob)
    return {
      media: { blobId, kind: 'photo', mime: shrunk.blob.type, takenAt: date ?? isoDate(new Date(file.lastModified)), width: shrunk.w, height: shrunk.h },
      trimmed: false,
    }
  }
  if (file.type.startsWith('video/') || /\.(mp4|mov|webm|m4v)$/i.test(file.name)) {
    const original = await videoInfo(file)
    const { blob, creation } = await shrinkVideo(file)
    const info = blob === file ? original : await videoInfo(blob).catch(() => original)
    await putBlob(blobId, blob)
    return {
      media: {
        blobId,
        kind: 'video',
        mime: blob.type || file.type,
        takenAt: isoDate(creation) ?? isoDate(new Date(file.lastModified)),
        duration: Math.min(MEDIA_MAX, info.duration || MEDIA_MAX),
        width: info.w,
        height: info.h,
      },
      trimmed: original.duration > MEDIA_MAX + 0.1,
    }
  }
  throw new Error('unsupported')
}
