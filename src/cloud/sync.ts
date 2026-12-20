import type { Trip } from '../model/types'
import { sanitizeTrip } from '../model/sanitize'
import { deleteTripQuiet, listTrips, onTripChange, putTripQuiet } from '../storage/db'
import { firebase } from './firebase'

/**
 * Sincroniza os roteiros (sem fotos e vídeos, que ficam no aparelho) em
 * users/{uid}/trips/{id}. A versão mais nova vence; apagar deixa uma marca
 * (deleted) para os outros aparelhos também apagarem.
 */
export type SyncState = { status: 'idle' | 'syncing' | 'error'; at?: number; count?: number }

const toCloud = (t: Trip) => ({ trip: JSON.parse(JSON.stringify(t)) as Record<string, unknown>, updatedAt: t.updatedAt, deleted: false })

export async function syncAll(uid: string): Promise<number> {
  const { db, F } = await firebase()
  const col = F.collection(db, 'users', uid, 'trips')
  const [snap, local] = await Promise.all([F.getDocs(col), listTrips()])
  const localById = new Map(local.map((t) => [t.id, t]))
  const seen = new Set<string>()
  let changed = 0
  for (const d of snap.docs) {
    seen.add(d.id)
    const data = d.data() as { trip?: unknown; updatedAt?: number; deleted?: boolean }
    const mine = localById.get(d.id)
    const remoteAt = typeof data.updatedAt === 'number' ? data.updatedAt : 0
    if (data.deleted) {
      if (mine && mine.updatedAt <= remoteAt) {
        await deleteTripQuiet(d.id)
        changed++
      } else if (mine) await F.setDoc(F.doc(col, mine.id), toCloud(mine))
      continue
    }
    const remote = sanitizeTrip(data.trip)
    if (!remote) continue
    if (!mine || remote.updatedAt > mine.updatedAt) {
      // Mantém as fotos e vídeos que existem só neste aparelho.
      if (mine) {
        const keep = new Map(mine.stops.map((s) => [s.id, s.gallery]))
        remote.stops = remote.stops.map((s) => ({ ...s, gallery: s.gallery ?? keep.get(s.id) }))
      }
      await putTripQuiet(remote)
      changed++
    } else if (mine.updatedAt > remote.updatedAt) {
      await F.setDoc(F.doc(col, mine.id), toCloud(mine))
    }
  }
  for (const t of local) if (!seen.has(t.id)) await F.setDoc(F.doc(col, t.id), toCloud(t))
  return changed
}

/** Envia cada mudança local enquanto a pessoa estiver logada. */
export function watchLocal(uid: string, onError: (e: unknown) => void): () => void {
  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  return onTripChange((e) => {
    const id = e.type === 'save' ? e.trip.id : e.id
    clearTimeout(timers.get(id))
    timers.set(
      id,
      setTimeout(async () => {
        try {
          const { db, F } = await firebase()
          const ref = F.doc(db, 'users', uid, 'trips', id)
          if (e.type === 'save') await F.setDoc(ref, toCloud(e.trip))
          else await F.setDoc(ref, { updatedAt: Date.now(), deleted: true })
        } catch (err) {
          onError(err)
        }
      }, 1500),
    )
  })
}
