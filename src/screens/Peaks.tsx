import { useEffect, useMemo, useState } from 'react'
import { useI18n } from '../i18n'
import { href } from '../router'
import { Icon } from '../components/Icons'
import { SiteFooter } from '../components/SiteFooter'
import { listTrips } from '../storage/db'
import type { Trip } from '../model/types'
import { formatDate } from '../anim/overlay'

interface Peak {
  name: string
  detail?: string
  altitude?: number
  visits: number
  first?: string
  trips: { id: string; title: string }[]
}

/** Minhas montanhas: todos os picos de todas as viagens, do mais alto ao mais baixo. */
export default function Peaks() {
  const { t, locale } = useI18n()
  const [trips, setTrips] = useState<Trip[]>()
  useEffect(() => {
    listTrips().then(setTrips).catch(() => setTrips([]))
  }, [])

  const peaks = useMemo(() => {
    const m = new Map<string, Peak>()
    for (const tr of trips ?? [])
      for (const s of tr.stops) {
        if (s.kind !== 'mountain') continue
        const p = m.get(s.name) ?? { name: s.name, detail: s.detail, visits: 0, trips: [] }
        p.visits++
        p.altitude = Math.max(p.altitude ?? 0, s.altitude ?? 0) || undefined
        if (s.date && (!p.first || s.date < p.first)) p.first = s.date
        if (!p.trips.some((x) => x.id === tr.id)) p.trips.push({ id: tr.id, title: tr.title })
        m.set(s.name, p)
      }
    return [...m.values()].sort((a, b) => (b.altitude ?? 0) - (a.altitude ?? 0))
  }, [trips])

  const max = Math.max(1, ...peaks.map((p) => p.altitude ?? 0))
  const sum = peaks.reduce((a, p) => a + (p.altitude ?? 0), 0)

  return (
    <div className="screen">
      <header className="topbar">
        <a className="btn btn-ghost back-btn" href={href({ name: 'home' })} aria-label={t('editor.back')}>
          <Icon name="back" />
          <span className="back-label">{t('editor.back')}</span>
        </a>
        <h2 style={{ fontSize: 18 }}>{t('peaks.title')}</h2>
      </header>
      <main className="container">
        {trips && !peaks.length && <p className="muted">{t('peaks.empty')}</p>}
        {peaks.length > 0 && (
          <>
            <section className="stats">
              <div className="hstat">
                <strong>{peaks.length}</strong>
                <span>{t('home.stats.peaks')}</span>
              </div>
              <div className="hstat">
                <strong>{peaks[0].altitude ? `${peaks[0].altitude.toLocaleString(locale)} m` : '–'}</strong>
                <span>{t('peaks.highest')}</span>
              </div>
              <div className="hstat">
                <strong>{sum.toLocaleString(locale)} m</strong>
                <span>{t('peaks.sum')}</span>
              </div>
              <div className="hstat">
                <strong>{peaks.reduce((a, p) => a + p.visits, 0)}</strong>
                <span>{t('peaks.visits')}</span>
              </div>
            </section>
            <ol className="peak-list">
              {peaks.map((p, i) => (
                <li key={p.name} className="card peak">
                  <span className="rank">{i + 1}</span>
                  <span className="info">
                    <strong>{p.name}</strong>
                    <span className="small muted">
                      {[p.detail, p.first && formatDate(p.first, locale), p.visits > 1 && t('peaks.times', { n: p.visits })].filter(Boolean).join(' · ')}
                    </span>
                    <span className="alt-bar">
                      <span style={{ width: `${((p.altitude ?? 0) / max) * 100}%` }} />
                    </span>
                    <span className="small">
                      {p.trips.map((x, j) => (
                        <a key={x.id} href={href({ name: 'editor', id: x.id })}>
                          {j ? ', ' : ''}
                          {x.title}
                        </a>
                      ))}
                    </span>
                  </span>
                  <span className="alt">{p.altitude ? `${p.altitude.toLocaleString(locale)} m` : '–'}</span>
                </li>
              ))}
            </ol>
          </>
        )}
        <SiteFooter />
      </main>
    </div>
  )
}
