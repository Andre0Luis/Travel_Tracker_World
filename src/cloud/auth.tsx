import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { cloudEnabled } from './config'
import { firebase } from './firebase'
import { syncAll, watchLocal, type SyncState } from './sync'
import { listTrips } from '../storage/db'

export interface Account {
  uid: string
  anonymous: boolean
  email?: string
  name?: string
  photo?: string
  provider?: string
}

interface AuthValue {
  enabled: boolean
  ready: boolean
  account: Account | null
  /** Logado com Google ou e-mail (não só o visitante anônimo). */
  registered: boolean
  isAdmin: boolean
  sync: SyncState
  syncNow: () => Promise<void>
  signInGoogle: () => Promise<void>
  /** Erro do login que voltou por redirecionamento (navegador sem janelas). */
  redirectError: unknown
  signInEmail: (email: string, password: string) => Promise<void>
  signUpEmail: (email: string, password: string, name: string) => Promise<void>
  resetPassword: (email: string) => Promise<void>
  signOut: () => Promise<void>
}

const Ctx = createContext<AuthValue | null>(null)

/** Um sinal a cada 2 min (poupa a cota grátis do Firebase em picos de acesso). */
const HEARTBEAT_MS = 120_000

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!cloudEnabled)
  const [account, setAccount] = useState<Account | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [sync, setSync] = useState<SyncState>({ status: 'idle' })
  const accountRef = useRef<Account | null>(null)
  const [redirectError, setRedirectError] = useState<unknown>(null)

  useEffect(() => {
    if (!cloudEnabled) return
    let stop = () => {}
    let alive = true
    // Se o Firebase não responder (rede bloqueada, navegador embutido), o app segue como visitante
    // e as telas que pedem conta mostram o convite para entrar, em vez de ficar carregando.
    const giveUp = setTimeout(() => alive && setReady(true), 8000)
    firebase().then(({ auth, A }) => {
      if (!alive) return
      // Volta do login por redirecionamento: mostra o erro, se houver.
      A.getRedirectResult(auth).catch((e) => alive && setRedirectError(e))
      stop = A.onAuthStateChanged(auth, (u) => {
        if (!u) {
          // Visitante anônimo: só para contar quem está online (nenhum dado pessoal).
          A.signInAnonymously(auth).catch(() => setReady(true))
          setAccount(null)
          return
        }
        const provider = u.providerData[0]?.providerId
        setAccount({
          uid: u.uid,
          anonymous: u.isAnonymous,
          email: u.email ?? undefined,
          name: u.displayName ?? undefined,
          photo: u.photoURL ?? undefined,
          provider,
        })
        setReady(true)
      })
    }).catch(() => alive && setReady(true))
    return () => {
      alive = false
      clearTimeout(giveUp)
      stop()
    }
  }, [])

  useEffect(() => {
    accountRef.current = account
  }, [account])

  // Presença: um sinal a cada 2 min enquanto a aba está visível.
  useEffect(() => {
    if (!account) return
    let timer: ReturnType<typeof setInterval> | undefined
    let lastBeat = 0
    const beat = async () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastBeat < HEARTBEAT_MS / 2) return
      lastBeat = Date.now()
      const { db, F } = await firebase()
      await F.setDoc(F.doc(db, 'presence', account.uid), { lastSeen: F.serverTimestamp(), anon: account.anonymous }).catch(() => {})
      if (!account.anonymous) {
        const ref = F.doc(db, 'users', account.uid)
        await F.updateDoc(ref, { lastSeen: F.serverTimestamp() }).catch(() => {})
      }
    }
    beat()
    timer = setInterval(beat, HEARTBEAT_MS)
    const vis = () => document.visibilityState === 'visible' && beat()
    document.addEventListener('visibilitychange', vis)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [account])

  const syncNow = useCallback(async () => {
    const a = accountRef.current
    if (!a || a.anonymous) return
    setSync({ status: 'syncing' })
    try {
      const count = await syncAll(a.uid)
      setSync({ status: 'idle', at: Date.now(), count })
      // Quantos roteiros a conta tem (para o painel do admin).
      const { db, F } = await firebase()
      const n = (await listTrips().catch(() => [])).length
      await F.updateDoc(F.doc(db, 'users', a.uid), { tripCount: n, lastSeen: F.serverTimestamp() }).catch(() => {})
    } catch {
      setSync({ status: 'error', at: Date.now() })
    }
  }, [])

  // Conta registrada: perfil mínimo, admin, sincronização inicial e contínua.
  useEffect(() => {
    if (!account || account.anonymous) {
      setIsAdmin(false)
      return
    }
    let alive = true
    ;(async () => {
      const { db, F } = await firebase()
      const ref = F.doc(db, 'users', account.uid)
      const snap = await F.getDoc(ref).catch(() => null)
      // Nome, e-mail e foto para o painel do admin (cortados no tamanho que as regras aceitam).
      const profile: Record<string, string> = {}
      if (account.name) profile.name = account.name.slice(0, 120)
      if (account.email) profile.email = account.email.slice(0, 200)
      if (account.photo?.startsWith('https://') && account.photo.length <= 600) profile.photo = account.photo
      if (snap && !snap.exists()) {
        await F.setDoc(ref, {
          createdAt: F.serverTimestamp(),
          lastSeen: F.serverTimestamp(),
          lastLogin: F.serverTimestamp(),
          provider: account.provider ?? 'password',
          ...profile,
        }).catch(() => {})
      } else if (snap) {
        await F.updateDoc(ref, { lastLogin: F.serverTimestamp(), lastSeen: F.serverTimestamp(), ...profile }).catch(() => {})
      }
      const admin = await F.getDoc(F.doc(db, 'admins', account.uid)).catch(() => null)
      if (alive) setIsAdmin(!!admin?.exists())
      if (alive) await syncNow()
    })()
    const unwatch = watchLocal(account.uid, () => setSync({ status: 'error', at: Date.now() }))
    return () => {
      alive = false
      unwatch()
    }
  }, [account, syncNow])

  const value = useMemo<AuthValue>(() => {
    const withSdk = async <T,>(fn: (s: Awaited<ReturnType<typeof firebase>>) => Promise<T>) => fn(await firebase())
    return {
      enabled: cloudEnabled,
      ready,
      account,
      registered: !!account && !account.anonymous,
      isAdmin,
      sync,
      syncNow,
      redirectError,
      signInGoogle: () =>
        withSdk(async ({ auth, A }) => {
          const provider = new A.GoogleAuthProvider()
          setRedirectError(null)
          try {
            await A.signInWithPopup(auth, provider)
          } catch (e) {
            // Navegadores dentro de apps bloqueiam a janela: faz o login na mesma aba.
            const code = (e as { code?: string })?.code ?? ''
            if (/popup-blocked|operation-not-supported|web-storage-unsupported|internal-error/.test(code)) {
              await A.signInWithRedirect(auth, provider)
              return
            }
            throw e
          }
        }),
      signInEmail: (email, password) =>
        withSdk(async ({ auth, A }) => {
          await A.signInWithEmailAndPassword(auth, email, password)
        }),
      signUpEmail: (email, password, name) =>
        withSdk(async ({ auth, A }) => {
          const cred = await A.createUserWithEmailAndPassword(auth, email, password)
          if (name) await A.updateProfile(cred.user, { displayName: name.slice(0, 80) })
          await A.sendEmailVerification(cred.user).catch(() => {})
          setAccount((a) => (a ? { ...a, name: name || a.name } : a))
        }),
      resetPassword: (email) => withSdk(({ auth, A }) => A.sendPasswordResetEmail(auth, email)),
      signOut: () => withSdk(({ auth, A }) => A.signOut(auth)),
    }
  }, [ready, account, isAdmin, sync, syncNow, redirectError])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth fora do AuthProvider')
  return v
}

/** Mensagem amigável a partir do código de erro do Firebase. */
export function authErrorKey(e: unknown): string {
  const code = (e as { code?: string })?.code ?? ''
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) return 'account.error.credentials'
  if (code.includes('email-already-in-use')) return 'account.error.inUse'
  if (code.includes('weak-password')) return 'account.error.weak'
  if (code.includes('invalid-email')) return 'account.error.email'
  if (code.includes('popup-closed') || code.includes('cancelled-popup')) return 'account.error.cancelled'
  if (code.includes('too-many-requests')) return 'account.error.tooMany'
  if (code.includes('network')) return 'account.error.network'
  if (code.includes('popup-blocked') || code.includes('operation-not-supported') || code.includes('web-storage-unsupported') || code.includes('disallowed'))
    return 'account.error.browser'
  if (code.includes('unauthorized-domain')) return 'account.error.domain'
  return 'account.error.generic'
}

/** Código curto do erro (ex.: auth/popup-blocked), para mostrar junto da mensagem. */
export function authErrorCode(e: unknown): string | undefined {
  const code = (e as { code?: string })?.code
  return typeof code === 'string' && /^[a-z]+\/[a-z-]{1,60}$/.test(code) ? code : undefined
}
