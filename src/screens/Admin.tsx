import { useCallback, useEffect, useState } from 'react'
import { useI18n } from '../i18n'
import { href } from '../router'
import { Icon } from '../components/Icons'
import { SiteFooter } from '../components/SiteFooter'
import { useAuth } from '../cloud/auth'
import { firebase } from '../cloud/firebase'
import { AdminUsage } from './AdminUsage'

interface Stats {
  registered: number
  onlineAll: number
  onlineRegistered: number
  visitors24h: number
  active24h: number
  active7d: number
  new7d: number
  new30d: number
  daily: { day: string; n: number }[]
  lastSeenDaily: { day: string; n: number }[]
  providers: { name: string; n: number }[]
  users: AdminUser[]
  /** Pessoas cadastradas online agora (nome, foto). */
  onlineUsers: AdminUser[]
  at: number
}

export interface AdminUser {
  uid: string
  name?: string
  email?: string
  photo?: string
  provider?: string
  tripCount?: number
  createdAt?: number
  lastSeen?: number
}

const ONLINE_MS = 5 * 60_000
const DAY = 86_400_000

async function loadStats(): Promise<Stats> {
  const { db, F } = await firebase()
  const now = Date.now()
  const ts = (ms: number) => F.Timestamp.fromMillis(ms)
  const users = F.collection(db, 'users')
  const presence = F.collection(db, 'presence')
  const count = async (q: Parameters<typeof F.getCountFromServer>[0]) => (await F.getCountFromServer(q)).data().count
  const [registered, visitors24h, active24h, active7d, new7d, onlineSnap, recent, list] = await Promise.all([
    count(users),
    count(F.query(presence, F.where('lastSeen', '>', ts(now - DAY)))),
    count(F.query(users, F.where('lastSeen', '>', ts(now - DAY)))),
    count(F.query(users, F.where('lastSeen', '>', ts(now - 7 * DAY)))),
    count(F.query(users, F.where('createdAt', '>', ts(now - 7 * DAY)))),
    F.getDocs(F.query(presence, F.where('lastSeen', '>', ts(now - ONLINE_MS)), F.limit(1000))),
    F.getDocs(F.query(users, F.where('createdAt', '>', ts(now - 30 * DAY)), F.limit(5000))),
    F.getDocs(F.query(users, F.orderBy('lastSeen', 'desc'), F.limit(300))),
  ])
  const ms = (v: unknown) => (v as { toMillis?: () => number } | undefined)?.toMillis?.()
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined)
  const toUser = (id: string, x: Record<string, unknown>): AdminUser => ({
    uid: id,
    name: str(x.name, 120),
    email: str(x.email, 200),
    photo: typeof x.photo === 'string' && x.photo.startsWith('https://') ? x.photo : undefined,
    provider: str(x.provider, 40),
    tripCount: typeof x.tripCount === 'number' ? x.tripCount : undefined,
    createdAt: ms(x.createdAt),
    lastSeen: ms(x.lastSeen),
  })
  const userList: AdminUser[] = list.docs.map((d) => {
    const x = d.data()
    return {
      uid: d.id,
      name: str(x.name, 120),
      email: str(x.email, 200),
      photo: typeof x.photo === 'string' && x.photo.startsWith('https://') ? x.photo : undefined,
      provider: str(x.provider, 40),
      tripCount: typeof x.tripCount === 'number' ? x.tripCount : undefined,
      createdAt: ms(x.createdAt),
      lastSeen: ms(x.lastSeen),
    }
  })
  const seen = new Map<string, number>()
  for (let i = 13; i >= 0; i--) seen.set(new Date(now - i * DAY).toISOString().slice(0, 10), 0)
  const prov = new Map<string, number>()
  for (const u of userList) {
    if (u.lastSeen) {
      const k = new Date(u.lastSeen).toISOString().slice(0, 10)
      if (seen.has(k)) seen.set(k, (seen.get(k) ?? 0) + 1)
    }
    const p = u.provider === 'google.com' ? 'Google' : u.provider === 'password' ? 'E-mail' : (u.provider ?? '?')
    prov.set(p, (prov.get(p) ?? 0) + 1)
  }
  const online = onlineSnap.docs.map((d) => d.data() as { anon?: boolean })
  // Quem está online e tem conta: busca o perfil (nome e foto) de cada um.
  const byUid = new Map(userList.map((u) => [u.uid, u]))
  const onlineIds = onlineSnap.docs.filter((d) => (d.data() as { anon?: boolean }).anon === false).map((d) => d.id)
  const onlineUsers = (
    await Promise.all(
      onlineIds.slice(0, 60).map(async (id) => {
        const known = byUid.get(id)
        if (known) return known
        const snap = await F.getDoc(F.doc(db, 'users', id)).catch(() => null)
        return snap?.exists() ? toUser(id, snap.data()) : { uid: id }
      }),
    )
  ).sort((a, b) => (a.name ?? a.email ?? '').localeCompare(b.name ?? b.email ?? ''))
  const byDay = new Map<string, number>()
  for (let i = 29; i >= 0; i--) byDay.set(new Date(now - i * DAY).toISOString().slice(0, 10), 0)
  for (const d of recent.docs) {
    const c = (d.data().createdAt as { toMillis?: () => number } | undefined)?.toMillis?.()
    if (!c) continue
    const k = new Date(c).toISOString().slice(0, 10)
    if (byDay.has(k)) byDay.set(k, (byDay.get(k) ?? 0) + 1)
  }
  return {
    registered,
    onlineAll: online.length,
    onlineRegistered: online.filter((o) => o.anon === false).length,
    visitors24h,
    active24h,
    active7d,
    new7d,
    new30d: recent.size,
    daily: [...byDay].map(([day, n]) => ({ day, n })),
    lastSeenDaily: [...seen].map(([day, n]) => ({ day, n })),
    providers: [...prov].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n),
    users: userList,
    onlineUsers,
    at: now,
  }
}

function Stat({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  const { locale } = useI18n()
  return (
    <div className={`card stat${accent ? ' accent' : ''}`}>
      <span className="value">{value.toLocaleString(locale)}</span>
      <span className="label small muted">{label}</span>
    </div>
  )
}

function Bars({ data, label, locale, todayLabel }: { data: { day: string; n: number }[]; label: string; locale: string; todayLabel: string }) {
  const max = Math.max(1, ...data.map((d) => d.n))
  return (
    <>
      <div className="bars" role="img" aria-label={label}>
        {data.map((d) => (
          <div key={d.day} className="bar" title={`${d.day}: ${d.n}`}>
            {d.n > 0 && <em>{d.n}</em>}
            <span style={{ height: `${(d.n / max) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="bars-axis small muted">
        <span>{new Date(data[0].day + 'T12:00:00').toLocaleDateString(locale, { day: '2-digit', month: 'short' })}</span>
        <span>{todayLabel}</span>
      </div>
    </>
  )
}

function ago(ms: number | undefined, locale: string): string {
  if (!ms) return '–'
  const s = (Date.now() - ms) / 1000
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  if (s < 60) return rtf.format(0, 'minute')
  if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute')
  if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour')
  return rtf.format(-Math.round(s / 86400), 'day')
}

function UserRow({ u, locale }: { u: AdminUser; locale: string }) {
  const online = !!u.lastSeen && Date.now() - u.lastSeen < ONLINE_MS
  const initial = (u.name || u.email || '?').slice(0, 1).toUpperCase()
  return (
    <li className="user-row">
      <span className="avatar-wrap">
        {u.photo ? <img className="avatar" src={u.photo} alt="" referrerPolicy="no-referrer" /> : <span className="avatar ph">{initial}</span>}
        {online && <span className="dot-online" aria-label="online" />}
      </span>
      <span className="who">
        <strong>{u.name || u.email || u.uid.slice(0, 8)}</strong>
        <span className="small muted">{u.email && u.name ? u.email : u.provider === 'google.com' ? 'Google' : u.provider}</span>
      </span>
      <span className="small muted when">
        {online ? <b className="online-label">online</b> : ago(u.lastSeen, locale)}
        <br />
        {u.tripCount !== undefined ? `${u.tripCount} 🗺` : ''}
      </span>
    </li>
  )
}

export default function Admin() {
  const { t, locale } = useI18n()
  const auth = useAuth()
  const [stats, setStats] = useState<Stats>()
  const [error, setError] = useState(false)
  const [q, setQ] = useState('')

  const refresh = useCallback(() => {
    setError(false)
    loadStats()
      .then(setStats)
      .catch(() => setError(true))
  }, [])

  useEffect(() => {
    if (!auth.isAdmin) return
    refresh()
    const id = setInterval(refresh, 60_000)
    return () => clearInterval(id)
  }, [auth.isAdmin, refresh])

  const filtered = (stats?.users ?? []).filter((u) => {
    const k = q.trim().toLowerCase()
    return !k || (u.name ?? '').toLowerCase().includes(k) || (u.email ?? '').toLowerCase().includes(k)
  })
  const provMax = Math.max(1, ...(stats?.providers.map((p) => p.n) ?? [1]))

  return (
    <div className="screen">
      <header className="topbar">
        <a className="btn btn-ghost back-btn" href={href({ name: 'account' })} aria-label={t('editor.back')}>
          <Icon name="back" />
          <span className="back-label">{t('editor.back')}</span>
        </a>
        <h2 style={{ fontSize: 18 }}>{t('admin.title')}</h2>
        <span className="spacer" />
        {auth.isAdmin && (
          <button className="btn btn-small" onClick={refresh}>
            <Icon name="restart" /> {t('admin.refresh')}
          </button>
        )}
      </header>
      <main className="container admin">
        {!auth.ready ? null : !auth.isAdmin ? (
          <p className="muted">{t('admin.denied')}</p>
        ) : error ? (
          <p style={{ color: 'var(--danger)' }}>{t('admin.error')}</p>
        ) : !stats ? (
          <p className="muted">{t('admin.loading')}</p>
        ) : (
          <>
            <section>
              <h3>{t('admin.now')}</h3>
              <div className="stat-grid">
                <Stat label={t('admin.onlineAll')} value={stats.onlineAll} accent />
                <Stat label={t('admin.onlineRegistered')} value={stats.onlineRegistered} />
                <Stat label={t('admin.visitors24h')} value={stats.visitors24h} />
              </div>
              <div className="card online-now">
                <h4>
                  <span className="dot-online static" aria-hidden="true" /> {t('admin.onlineNames')}
                </h4>
                {stats.onlineUsers.length ? (
                  <ul className="online-list">
                    {stats.onlineUsers.map((u) => (
                      <li key={u.uid} className="online-person">
                        {u.photo ? (
                          <img className="avatar sm" src={u.photo} alt="" referrerPolicy="no-referrer" />
                        ) : (
                          <span className="avatar sm ph">{(u.name || u.email || '?').slice(0, 1).toUpperCase()}</span>
                        )}
                        <span>{u.name || u.email || u.uid.slice(0, 8)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted small">{t('admin.onlineNone')}</p>
                )}
                {stats.onlineAll > stats.onlineRegistered && (
                  <p className="muted small">{t('admin.onlineVisitors', { n: stats.onlineAll - stats.onlineRegistered })}</p>
                )}
              </div>
            </section>
            <section>
              <h3>{t('admin.accounts')}</h3>
              <div className="stat-grid">
                <Stat label={t('admin.registered')} value={stats.registered} accent />
                <Stat label={t('admin.active24h')} value={stats.active24h} />
                <Stat label={t('admin.active7d')} value={stats.active7d} />
                <Stat label={t('admin.new7d')} value={stats.new7d} />
                <Stat label={t('admin.new30d')} value={stats.new30d} />
              </div>
            </section>
            <div className="chart-grid">
              <section className="card chart-card">
                <h3>{t('admin.signupsChart')}</h3>
                <Bars data={stats.daily} label={t('admin.signupsChart')} locale={locale} todayLabel={t('admin.today')} />
              </section>
              <section className="card chart-card">
                <h3>{t('admin.lastSeenChart')}</h3>
                <Bars data={stats.lastSeenDaily} label={t('admin.lastSeenChart')} locale={locale} todayLabel={t('admin.today')} />
              </section>
              <section className="card chart-card">
                <h3>{t('admin.providers')}</h3>
                <ul className="hbars">
                  {stats.providers.map((p) => (
                    <li key={p.name}>
                      <span className="small">{p.name}</span>
                      <span className="track">
                        <span style={{ width: `${(p.n / provMax) * 100}%` }} />
                      </span>
                      <b>{p.n}</b>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
            <AdminUsage />
            <section className="card users-card">
              <div className="users-head">
                <h3>
                  {t('admin.users')} <span className="muted small">({stats.users.length.toLocaleString(locale)})</span>
                </h3>
                <input type="search" placeholder={t('admin.search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('admin.search')} />
              </div>
              {filtered.length ? (
                <ul className="user-list">
                  {filtered.map((u) => (
                    <UserRow key={u.uid} u={u} locale={locale} />
                  ))}
                </ul>
              ) : (
                <p className="muted small">{t('admin.noUsers')}</p>
              )}
            </section>
            <p className="muted small">
              {t('admin.note', { time: new Date(stats.at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) })}
            </p>
          </>
        )}
        <SiteFooter />
      </main>
    </div>
  )
}
