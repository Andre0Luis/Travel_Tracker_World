import { useCallback, useEffect, useState } from 'react'
import { useI18n } from '../i18n'
import { href } from '../router'
import { Icon } from '../components/Icons'
import { SiteFooter } from '../components/SiteFooter'
import { useAuth } from '../cloud/auth'
import { firebase } from '../cloud/firebase'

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
  at: number
}

const ONLINE_MS = 2.5 * 60_000
const DAY = 86_400_000

async function loadStats(): Promise<Stats> {
  const { db, F } = await firebase()
  const now = Date.now()
  const ts = (ms: number) => F.Timestamp.fromMillis(ms)
  const users = F.collection(db, 'users')
  const presence = F.collection(db, 'presence')
  const count = async (q: Parameters<typeof F.getCountFromServer>[0]) => (await F.getCountFromServer(q)).data().count
  const [registered, visitors24h, active24h, active7d, new7d, onlineSnap, recent] = await Promise.all([
    count(users),
    count(F.query(presence, F.where('lastSeen', '>', ts(now - DAY)))),
    count(F.query(users, F.where('lastSeen', '>', ts(now - DAY)))),
    count(F.query(users, F.where('lastSeen', '>', ts(now - 7 * DAY)))),
    count(F.query(users, F.where('createdAt', '>', ts(now - 7 * DAY)))),
    F.getDocs(F.query(presence, F.where('lastSeen', '>', ts(now - ONLINE_MS)), F.limit(1000))),
    F.getDocs(F.query(users, F.where('createdAt', '>', ts(now - 30 * DAY)), F.limit(5000))),
  ])
  const online = onlineSnap.docs.map((d) => d.data() as { anon?: boolean })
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

export default function Admin() {
  const { t, locale } = useI18n()
  const auth = useAuth()
  const [stats, setStats] = useState<Stats>()
  const [error, setError] = useState(false)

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

  const max = Math.max(1, ...(stats?.daily.map((d) => d.n) ?? [1]))

  return (
    <div className="screen">
      <header className="topbar">
        <a className="btn btn-ghost btn-icon" href={href({ name: 'account' })} aria-label={t('editor.back')}>
          <Icon name="back" />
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
            <section className="card chart-card">
              <h3>{t('admin.signupsChart')}</h3>
              <div className="bars" role="img" aria-label={t('admin.signupsChart')}>
                {stats.daily.map((d) => (
                  <div key={d.day} className="bar" title={`${d.day}: ${d.n}`}>
                    <span style={{ height: `${(d.n / max) * 100}%` }} />
                  </div>
                ))}
              </div>
              <div className="bars-axis small muted">
                <span>{new Date(stats.daily[0].day).toLocaleDateString(locale, { day: '2-digit', month: 'short' })}</span>
                <span>{t('admin.today')}</span>
              </div>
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
