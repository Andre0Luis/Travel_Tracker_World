export type Transport = 'plane' | 'car' | 'van' | 'train' | 'bus' | 'boat' | 'bike' | 'walk'

export const TRANSPORTS: Transport[] = ['plane', 'car', 'van', 'train', 'bus', 'boat', 'bike', 'walk']

export type LngLat = [number, number]

export interface StopMedia {
  /** Chave do blob no IndexedDB. */
  blobId: string
  kind: 'photo' | 'video'
  mime: string
  /** Data em que a foto ou o vídeo foi feito (ISO, só a data). */
  takenAt?: string
  /** Duração do vídeo em segundos (no máximo 10). */
  duration?: number
  width?: number
  height?: number
}

export type StopKind = 'city' | 'mountain'

export type StopPause = 'short' | 'long'

export const MAX_NOTE = 90

/** Cada parada aceita até 3 fotos OU 1 vídeo (decisão do produto). */
export const MAX_PHOTOS_PER_STOP = 3

/** Garante a regra 3 fotos ou 1 vídeo: com um vídeo, fica só ele; sem vídeo, as 3 primeiras fotos. */
export function fitGallery(list: StopMedia[]): StopMedia[] {
  const video = list.find((m) => m.kind === 'video')
  return video ? [video] : list.slice(0, MAX_PHOTOS_PER_STOP)
}

/** Ainda dá para adicionar mídia nesta galeria? */
export function galleryHasRoom(list: StopMedia[]): boolean {
  return !list.some((m) => m.kind === 'video') && list.length < MAX_PHOTOS_PER_STOP
}

export interface Stop {
  id: string
  name: string
  /** País ou região, para mostrar abaixo do nome. */
  detail?: string
  coord: LngLat
  /** Data de chegada (ISO, só a data). */
  date?: string
  /** Fotos e vídeos curtos do lugar, mostrados na chegada antes de partir. */
  gallery?: StopMedia[]
  /** Montanha mostra o pico e a altitude. */
  kind?: StopKind
  /** Altitude em metros (montanhas). */
  altitude?: number
  /** Legenda curta mostrada no vídeo na chegada. */
  note?: string
  /** Tempo parado no lugar: rápido, normal (sem valor) ou longo. */
  pause?: StopPause
  /** @deprecated versão antiga com uma só mídia; lida por migrateTrip. */
  media?: StopMedia
}

export function galleryOf(s: Stop): StopMedia[] {
  return s.gallery ?? (s.media ? [s.media] : [])
}

/** Atualiza viagens salvas em versões anteriores. */
export function migrateTrip(t: Trip): Trip {
  return {
    ...t,
    stops: t.stops.map((s) => {
      if (!s.media) return s
      const { media, ...rest } = s
      return { ...rest, gallery: rest.gallery ?? [media] }
    }),
  }
}

export interface Leg {
  /** Transporte usado para chegar à parada de mesmo índice + 1. */
  transport: Transport
  /** Por terra: true = linha curva em vez da estrada real. */
  straight?: boolean
  /**
   * Curvatura da linha (avião, barco e trechos sem estrada): 0 = reta,
   * positivo curva para a esquerda, negativo para a direita. Sem valor, usa o padrão do transporte.
   */
  bend?: number
  /** Estrada calculada (OSRM), guardada para funcionar offline. */
  route?: { key: string; line: string; km?: number }
}

export type MapStyleId = 'light' | 'dark' | 'colorful' | 'satellite'
export type AspectId = '9:16' | '1:1'

export type StopZoom = 'normal' | 'close' | 'closer'

export const STOP_ZOOMS: StopZoom[] = ['normal', 'close', 'closer']

export interface TripStyle {
  map: MapStyleId
  routeColor: string
  /** Multiplicador de velocidade: 0.5 lento, 1 normal, 2 rápido. */
  speed: number
  aspect: AspectId
  /** Relevo: sombra nas montanhas e câmera inclinada em 3D nas paradas de montanha. */
  relief?: boolean
  /** Zoom na chegada de cada parada (montanhas chegam ainda mais perto e dão a volta no pico). */
  zoom?: StopZoom
  /** Música de fundo (sem valor = animada). */
  music?: 'happy' | 'chill' | 'none'
  /** Esconde o crédito "Roteiro criado com ..." no fim do vídeo. */
  hideAiCredit?: boolean
}

export const musicOf = (s: TripStyle) => s.music ?? 'happy'

export interface Trip {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  stops: Stop[]
  /** legs[i] liga stops[i] a stops[i + 1]. */
  legs: Leg[]
  style: TripStyle
  /** De onde a viagem veio. */
  source?: 'manual' | 'google'
  /** Nome da IA que montou o roteiro (aparece no fim do vídeo). */
  aiBy?: string
}

export const ROUTE_COLORS = ['#F25C2A', '#0E7C86', '#FFC145', '#14213D', '#E23D6E', '#FFFFFF']

export const DEFAULT_STYLE: TripStyle = {
  map: 'colorful',
  routeColor: '#F25C2A',
  speed: 1,
  aspect: '9:16',
}

export function newId(): string {
  return crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)
}

export function emptyTrip(title: string): Trip {
  const now = Date.now()
  return { id: newId(), title, createdAt: now, updatedAt: now, stops: [], legs: [], style: { ...DEFAULT_STYLE }, source: 'manual' }
}

/** Mantém legs com o tamanho certo depois de mudar as paradas. */
export function normalizeLegs(stops: Stop[], legs: Leg[], fallback: Transport = 'plane'): Leg[] {
  const n = Math.max(0, stops.length - 1)
  const out = legs.slice(0, n)
  while (out.length < n) out.push({ transport: fallback })
  return out
}
