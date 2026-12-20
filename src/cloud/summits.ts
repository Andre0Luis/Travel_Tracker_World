import { firebase } from './firebase'

/** Uma montanha que a pessoa fez (cadastrada à mão em Minhas montanhas, só com conta). */
export interface Summit {
  id: string
  name: string
  place?: string
  date?: string
  altitude?: number
  coord?: [number, number]
  updatedAt: number
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** Limpa os campos antes de gravar (as regras do Firestore conferem de novo). */
export function cleanSummit(s: Partial<Summit> & { name: string }): Omit<Summit, 'id'> {
  const out: Omit<Summit, 'id'> = { name: s.name.trim().slice(0, 120), updatedAt: Date.now() }
  const place = s.place?.trim().slice(0, 160)
  if (place) out.place = place
  if (s.date && DATE_RE.test(s.date)) out.date = s.date
  if (typeof s.altitude === 'number' && Number.isFinite(s.altitude) && s.altitude >= -500 && s.altitude <= 9000) out.altitude = Math.round(s.altitude)
  if (s.coord && s.coord.every((n) => Number.isFinite(n)) && Math.abs(s.coord[1]) <= 90) out.coord = [s.coord[0], s.coord[1]]
  return out
}

export async function listSummits(uid: string): Promise<Summit[]> {
  const { db, F } = await firebase()
  const snap = await F.getDocs(F.collection(db, 'users', uid, 'summits'))
  return snap.docs.map((d) => ({ ...(d.data() as Omit<Summit, 'id'>), id: d.id }))
}

export async function saveSummit(uid: string, s: Partial<Summit> & { name: string }): Promise<Summit> {
  const { db, F } = await firebase()
  const id = s.id ?? crypto.randomUUID().replace(/-/g, '').slice(0, 20)
  const data = cleanSummit(s)
  await F.setDoc(F.doc(db, 'users', uid, 'summits', id), data)
  return { ...data, id }
}

export async function deleteSummit(uid: string, id: string): Promise<void> {
  const { db, F } = await firebase()
  await F.deleteDoc(F.doc(db, 'users', uid, 'summits', id))
}
