import { useCallback, useEffect, useState } from 'react'
import { useI18n } from '../i18n'
import { Icon } from '../components/Icons'
import { firebase } from '../cloud/firebase'
import { SITE_URL } from '../cloud/config'
import { SOURCES } from '../cloud/stats'

const DAY = 86_400_000
const DAYS = 14

interface FeedbackItem {
  id: string
  kind: string
  text: string
  contact?: string
  page?: string
  lang?: string
  ua?: string
  at?: number
}

interface Usage {
  days: string[]
  /** contador → valores por dia (mesma ordem de days) */
  series: Map<string, number[]>
  feedback: FeedbackItem[]
}

async function loadUsage(): Promise<Usage> {
  const { db, F } = await firebase()
  const now = Date.now()
  const days = Array.from({ length: DAYS }, (_, i) => new Date(now - (DAYS - 1 - i) * DAY).toISOString().slice(0, 10))
  const series = new Map<string, number[]>()
  const snaps = await Promise.all(days.map((d) => F.getDocs(F.collection(db, 'stats', d, 'c')).catch(() => null)))
  snaps.forEach((snap, i) =>
    snap?.docs.forEach((doc) => {
      const n = Number(doc.data().n) || 0
      const arr = series.get(doc.id) ?? Array(DAYS).fill(0)
      arr[i] = n
      series.set(doc.id, arr)
    }),
  )
  const fb = await F.getDocs(F.query(F.collection(db, 'feedback'), F.orderBy('createdAt', 'desc'), F.limit(50))).catch(() => null)
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined)
  const feedback: FeedbackItem[] = (fb?.docs ?? []).map((d) => {
    const x = d.data()
    return {
      id: d.id,
      kind: str(x.kind, 10) ?? 'other',
      text: str(x.text, 1500) ?? '',
      contact: str(x.contact, 200),
      page: str(x.page, 100),
      lang: str(x.lang, 8),
      ua: str(x.ua, 200),
      at: (x.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.(),
    }
  })
  return { days, series, feedback }
}

const sum = (a?: number[]) => (a ?? []).reduce((s, n) => s + n, 0)

function HBars({ rows, label }: { rows: { name: string; n: number }[]; label: string }) {
  const { t } = useI18n()
  const max = Math.max(1, ...rows.map((r) => r.n))
  return (
    <section className="card chart-card">
      <h3>{label}</h3>
      {rows.length ? (
        <ul className="hbars">
          {rows.map((r) => (
            <li key={r.name}>
              <span className="small">{r.name}</span>
              <span className="track">
                <span style={{ width: `${(r.n / max) * 100}%` }} />
              </span>
              <b>{r.n}</b>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">{t('usage.empty')}</p>
      )}
    </section>
  )
}

function DayBars({ days, values, label }: { days: string[]; values: number[]; label: string }) {
  const { t, locale } = useI18n()
  const max = Math.max(1, ...values)
  return (
    <section className="card chart-card">
      <h3>{label}</h3>
      <div className="bars" role="img" aria-label={label}>
        {days.map((d, i) => (
          <div key={d} className="bar" title={`${d}: ${values[i]}`}>
            {values[i] > 0 && <em>{values[i]}</em>}
            <span style={{ height: `${(values[i] / max) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="bars-axis small muted">
        <span>{new Date(days[0] + 'T12:00:00').toLocaleDateString(locale, { day: '2-digit', month: 'short' })}</span>
        <span>{t('admin.today')}</span>
      </div>
    </section>
  )
}

const TRANSPORT_NAMES: Record<
  string,
  'transport.plane' | 'transport.car' | 'transport.van' | 'transport.bus' | 'transport.train' | 'transport.boat' | 'transport.bike' | 'transport.walk'
> = {
  plane: 'transport.plane',
  car: 'transport.car',
  van: 'transport.van',
  bus: 'transport.bus',
  train: 'transport.train',
  boat: 'transport.boat',
  bike: 'transport.bike',
  walk: 'transport.walk',
}
const TRANSPORT_LABEL: Record<string, string> = { plane: '✈️', car: '🚗', van: '🚐', bus: '🚌', train: '🚆', boat: '⛴️', bike: '🚲', walk: '🥾' }

/** Painel de uso do app: visitas, origem, vídeos, IA, compartilhamentos, países e recados. */
export function AdminUsage() {
  const { t, locale } = useI18n()
  const [u, setU] = useState<Usage>()
  const [err, setErr] = useState(false)
  const [copied, setCopied] = useState('')

  const load = useCallback(() => {
    setErr(false)
    loadUsage()
      .then(setU)
      .catch(() => setErr(true))
  }, [])
  useEffect(load, [load])

  if (err) return <p style={{ color: 'var(--danger)' }}>{t('admin.error')}</p>
  if (!u) return <p className="muted">{t('admin.loading')}</p>

  const s = (k: string) => u.series.get(k) ?? Array(DAYS).fill(0)
  const group = (prefix: string, rename?: (k: string) => string) =>
    [...u.series]
      .filter(([k]) => k.startsWith(prefix))
      .map(([k, v]) => ({ name: rename ? rename(k.slice(prefix.length)) : k.slice(prefix.length), n: sum(v) }))
      .filter((r) => r.n > 0)
      .sort((a, b) => b.n - a.n)
  const cap = (k: string) => k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  const last = DAYS - 1
  const remove = async (id: string) => {
    const { db, F } = await firebase()
    await F.deleteDoc(F.doc(db, 'feedback', id)).catch(() => {})
    setU((x) => (x ? { ...x, feedback: x.feedback.filter((f) => f.id !== id) } : x))
  }
  const copy = async (url: string) => {
    await navigator.clipboard.writeText(url).catch(() => {})
    setCopied(url)
    setTimeout(() => setCopied(''), 1500)
  }

  return (
    <>
      <section>
        <div className="users-head">
          <h3>{t('usage.title')}</h3>
          <button className="btn btn-small" onClick={load}>
            <Icon name="restart" /> {t('admin.refresh')}
          </button>
        </div>
        <div className="stat-grid">
          {[
            ['visits', t('usage.visitsToday'), s('visits')[last], true],
            ['visits14', t('usage.visits14'), sum(s('visits'))],
            ['exports', t('usage.exports14'), sum(s('exports'))],
            ['trip_new', t('usage.tripsNew'), sum(s('trip_new'))],
            ['ai', t('usage.ai'), sum(s('ai_copy'))],
            ['link_create', t('usage.linkCreate'), sum(s('link_create'))],
            ['shares', t('usage.shares'), group('share_').reduce((a, r) => a + r.n, 0)],
            ['feedback', t('usage.feedback'), sum(s('feedback'))],
          ].map(([k, label, v, accent]) => (
            <div key={k as string} className={`card stat${accent ? ' accent' : ''}`}>
              <span className="value">{(v as number).toLocaleString(locale)}</span>
              <span className="label small muted">{label as string}</span>
            </div>
          ))}
        </div>
      </section>
      <div className="chart-grid">
        <DayBars days={u.days} values={s('visits')} label={t('usage.visitsChart')} />
        <DayBars days={u.days} values={s('exports')} label={t('usage.exportsChart')} />
        <HBars rows={group('src_', cap)} label={t('usage.sources')} />
        <HBars rows={group('tr_', (k) => `${TRANSPORT_LABEL[k] ?? ''} ${TRANSPORT_NAMES[k] ? t(TRANSPORT_NAMES[k]) : k}`)} label={t('usage.transports')} />
        <HBars rows={group('c_', cap).slice(0, 12)} label={t('usage.countries')} />
        <HBars
          rows={[
            { name: t('usage.aiOpen'), n: sum(s('ai_open')) },
            { name: t('usage.aiCopy'), n: sum(s('ai_copy')) },
            ...group('ai_')
              .filter((r) => !['open', 'copy'].includes(r.name))
              .map((r) => ({ ...r, name: cap(r.name) })),
            { name: t('usage.linkOpen'), n: sum(s('link_open')) },
            { name: t('usage.linkCreate'), n: sum(s('link_create')) },
          ].filter((r) => r.n > 0)}
          label={t('usage.aiFunnel')}
        />
        <HBars rows={group('share_', cap)} label={t('usage.sharesBy')} />
      </div>
      <section className="card">
        <h3>{t('usage.tagged')}</h3>
        <p className="muted small">{t('usage.taggedBody')}</p>
        <ul className="tagged-links">
          {SOURCES.filter((x) => !['google', 'link', 'share', 'direct', 'other'].includes(x)).map((src) => {
            const url = `${SITE_URL}?src=${src}`
            return (
              <li key={src}>
                <span className="small">
                  <b>{cap(src)}</b> <code>{url}</code>
                </span>
                <button className="btn btn-small" onClick={() => copy(url)}>
                  <Icon name="copy" /> {copied === url ? t('share.copied') : t('share.copy')}
                </button>
              </li>
            )
          })}
        </ul>
      </section>
      <section className="card">
        <h3>
          {t('usage.inbox')} <span className="muted small">({u.feedback.length})</span>
        </h3>
        {u.feedback.length ? (
          <ul className="feedback-list">
            {u.feedback.map((f) => (
              <li key={f.id}>
                <div className="feedback-meta small muted">
                  <span className={`badge-kind kind-${f.kind}`}>
                    {t(f.kind === 'bug' ? 'feedback.kind.bug' : f.kind === 'idea' ? 'feedback.kind.idea' : 'feedback.kind.other')}
                  </span>
                  {f.at && <span>{new Date(f.at).toLocaleString(locale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>}
                  {f.page && <span>{f.page}</span>}
                  {f.ua && <span title={f.ua}>{/Mobile|Android|iPhone/i.test(f.ua) ? '📱' : '💻'}</span>}
                </div>
                <p className="feedback-text">{f.text}</p>
                {f.contact && <p className="small">↩ {f.contact}</p>}
                <button className="btn btn-ghost btn-small" onClick={() => remove(f.id)} aria-label={t('usage.archive')}>
                  <Icon name="trash" /> {t('usage.archive')}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">{t('usage.inboxEmpty')}</p>
        )}
      </section>
      <section className="card quota-card">
        <h3>{t('usage.quota')}</h3>
        <p className="small">{t('usage.quotaBody')}</p>
      </section>
    </>
  )
}
