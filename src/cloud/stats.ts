/**
 * Contadores de uso, anônimos: só números por dia (stats/{dia}/c/{chave} = { n }).
 * Nada identifica a pessoa. Se a nuvem estiver fora ou a cota acabar, nada quebra.
 */
import { cloudEnabled } from './config'
import type { Trip } from '../model/types'

const KEY_RE = /^[a-z0-9_]{1,40}$/
/** Teto por sessão, para um pico de acessos não gastar a cota grátis do Firebase. */
const MAX_PER_SESSION = 40
let sent = 0

export const SOURCES = [
  'instagram',
  'whatsapp',
  'facebook',
  'x',
  'telegram',
  'tiktok',
  'youtube',
  'linkedin',
  'google',
  'link',
  'share',
  'direct',
  'other',
] as const

export const today = (d = new Date()) => d.toISOString().slice(0, 10)

export function statKey(raw: string): string | null {
  const k = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40)
  return KEY_RE.test(k) ? k : null
}

/** Soma 1 em cada contador (sem esperar e sem erro visível). */
export function track(...keys: string[]): void {
  if (!cloudEnabled) return
  const list = [...new Set(keys.map(statKey).filter((k): k is string => !!k))]
  if (!list.length || sent + list.length > MAX_PER_SESSION) return
  sent += list.length
  void (async () => {
    try {
      const { firebase } = await import('./firebase')
      const { auth, db, F } = await firebase()
      await auth.authStateReady()
      if (!auth.currentUser) return
      const day = today()
      await Promise.all(list.map((k) => F.setDoc(F.doc(db, 'stats', day, 'c', k), { n: F.increment(1) }, { merge: true }).catch(() => {})))
    } catch {
      /* sem nuvem: tudo bem */
    }
  })()
}

/** De onde a pessoa veio: ?src=, utm_source ou o site anterior. */
export function visitSource(search: string, referrer: string): string {
  const p = new URLSearchParams(search)
  const tag = statKey(p.get('src') ?? p.get('utm_source') ?? '')
  if (tag) return (SOURCES as readonly string[]).includes(tag) ? tag : 'other'
  let host = ''
  try {
    host = referrer ? new URL(referrer).hostname.replace(/^www\.|^m\.|^l\./, '') : ''
  } catch {
    host = ''
  }
  if (!host || (typeof location !== 'undefined' && host === location.hostname)) return 'direct'
  const map: [RegExp, string][] = [
    [/instagram\.com$/, 'instagram'],
    [/(facebook\.com|fb\.com|fb\.me)$/, 'facebook'],
    [/whatsapp\.(com|net)$|wa\.me$/, 'whatsapp'],
    [/^t\.co$|(twitter|x)\.com$/, 'x'],
    [/t\.me$|telegram\.org$/, 'telegram'],
    [/tiktok\.com$/, 'tiktok'],
    [/youtube\.com$|youtu\.be$/, 'youtube'],
    [/linkedin\.com$|lnkd\.in$/, 'linkedin'],
    [/google\./, 'google'],
  ]
  return map.find(([re]) => re.test(host))?.[1] ?? 'other'
}

/** Conta a visita uma vez por sessão, com a origem. */
export function trackVisit(): void {
  try {
    if (sessionStorage.getItem('ttw.visit')) return
    sessionStorage.setItem('ttw.visit', '1')
  } catch {
    /* modo privado */
  }
  track('visits', `src_${visitSource(location.search, document.referrer)}`)
}

/** País de uma parada, a partir do texto do lugar ("Paraná, Brasil" → brasil). */
export function countryOf(detail?: string): string | null {
  if (!detail) return null
  const last = detail.split(',').pop()?.trim()
  return last ? statKey(last) : null
}

/** Conta um vídeo exportado, com os transportes e até 5 países da viagem. */
export function trackExport(trip: Trip): void {
  const tr = [...new Set(trip.legs.map((l) => l.transport))].map((t) => `tr_${t}`)
  const countries = [...new Set(trip.stops.map((s) => countryOf(s.detail)).filter((c): c is string => !!c))].slice(0, 5).map((c) => `c_${c}`.slice(0, 40))
  track('exports', ...tr, ...countries)
}
