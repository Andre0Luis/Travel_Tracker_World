import { firebaseConfig } from './config'

/** Carrega o Firebase só quando preciso, para não pesar a primeira tela. */
let sdk: Promise<Sdk> | null = null

async function load() {
  const [{ initializeApp }, auth, fs] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')])
  const app = initializeApp(firebaseConfig)
  const a = auth.initializeAuth(app, {
    persistence: [auth.indexedDBLocalPersistence, auth.browserLocalPersistence],
    popupRedirectResolver: auth.browserPopupRedirectResolver,
  })
  const db = fs.initializeFirestore(app, { ignoreUndefinedProperties: true })
  return { app, auth: a, db, A: auth, F: fs }
}

export type Sdk = Awaited<ReturnType<typeof load>>

export function firebase(): Promise<Sdk> {
  sdk ??= load()
  return sdk
}
