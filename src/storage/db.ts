import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { galleryOf, migrateTrip, type Trip } from '../model/types'
import { isMediaMime, isSafeId, sanitizeTrip } from '../model/sanitize'

/** Backups maiores que isso são recusados (evita travar o aparelho). */
export const MAX_BACKUP_BYTES = 1024 * 1024 * 1024

interface TTWSchema extends DBSchema {
  trips: { key: string; value: Trip; indexes: { updatedAt: number } }
  blobs: { key: string; value: Blob }
}

let dbPromise: Promise<IDBPDatabase<TTWSchema>> | null = null

function db() {
  dbPromise ??= openDB<TTWSchema>('travel-tracker-world', 1, {
    upgrade(d) {
      const trips = d.createObjectStore('trips', { keyPath: 'id' })
      trips.createIndex('updatedAt', 'updatedAt')
      d.createObjectStore('blobs')
    },
  })
  return dbPromise
}

export async function listTrips(): Promise<Trip[]> {
  const all = (await (await db()).getAll('trips')).map(migrateTrip)
  return all.sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getTrip(id: string): Promise<Trip | undefined> {
  const t = await (await db()).get('trips', id)
  return t && migrateTrip(t)
}

export async function saveTrip(trip: Trip): Promise<void> {
  await (await db()).put('trips', { ...trip, updatedAt: Date.now() })
}

export async function deleteTrip(trip: Trip): Promise<void> {
  const d = await db()
  const tx = d.transaction(['trips', 'blobs'], 'readwrite')
  for (const s of trip.stops) for (const m of galleryOf(s)) await tx.objectStore('blobs').delete(m.blobId)
  await tx.objectStore('trips').delete(trip.id)
  await tx.done
}

export async function putBlob(id: string, blob: Blob): Promise<void> {
  await (await db()).put('blobs', blob, id)
}

export async function getBlob(id: string): Promise<Blob | undefined> {
  return (await db()).get('blobs', id)
}

export async function deleteBlob(id: string): Promise<void> {
  await (await db()).delete('blobs', id)
}

// ---------- Backup em JSON (os dados são da pessoa: sem prisão) ----------

interface Backup {
  app: 'travel-tracker-world'
  version: 1
  exportedAt: string
  trips: Trip[]
  blobs: Record<string, { type: string; data: string }>
}

function blobToBase64(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
    r.onerror = () => reject(r.error)
    r.readAsDataURL(b)
  })
}

export async function exportBackup(): Promise<Blob> {
  const trips = await listTrips()
  const blobs: Backup['blobs'] = {}
  for (const t of trips)
    for (const s of t.stops)
      for (const m of galleryOf(s)) {
        const b = await getBlob(m.blobId)
        if (b) blobs[m.blobId] = { type: b.type, data: await blobToBase64(b) }
      }
  const backup: Backup = { app: 'travel-tracker-world', version: 1, exportedAt: new Date().toISOString(), trips, blobs }
  return new Blob([JSON.stringify(backup)], { type: 'application/json' })
}

export async function importBackup(file: Blob): Promise<number> {
  if (file.size > MAX_BACKUP_BYTES) throw new Error('backup too large')
  const data = JSON.parse(await file.text()) as Partial<Backup>
  if (data?.app !== 'travel-tracker-world' || !Array.isArray(data.trips)) throw new Error('invalid backup')
  const trips = data.trips.map(sanitizeTrip).filter((t): t is Trip => !!t)
  if (!trips.length && data.trips.length) throw new Error('invalid backup')
  // Só os arquivos que as viagens usam, e só fotos e vídeos.
  const wanted = new Set(trips.flatMap((t) => t.stops.flatMap((s) => galleryOf(s).map((m) => m.blobId))))
  const blobs = data.blobs && typeof data.blobs === 'object' ? data.blobs : {}
  for (const [bid, b] of Object.entries(blobs)) {
    if (!isSafeId(bid) || !wanted.has(bid) || !b || !isMediaMime(b.type) || typeof b.data !== 'string') continue
    const bin = Uint8Array.from(atob(b.data), (c) => c.charCodeAt(0))
    await putBlob(bid, new Blob([bin], { type: b.type }))
  }
  const d = await db()
  for (const t of trips) await d.put('trips', t)
  return trips.length
}
