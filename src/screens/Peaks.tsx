import { useCallback, useEffect, useMemo, useState } from 'react'
import { useI18n } from '../i18n'
import { href } from '../router'
import { Icon } from '../components/Icons'
import { SiteFooter } from '../components/SiteFooter'
import { listTrips } from '../storage/db'
import type { Trip } from '../model/types'
import { formatDate } from '../anim/overlay'
import { useAuth } from '../cloud/auth'
import { deleteSummit, listSummits, saveSummit, type Summit } from '../cloud/summits'
import { LoginGate } from '../components/LoginGate'
import { SearchBox } from '../components/SearchBox'
import { elevationOf, type Place } from '../geo/search'

interface Peak {
  name: string
  detail?: string
  altitude?: number
  visits: number
  first?: string
  trips: { id: string; title: string }[]
  summitId?: string
}

/** Minhas montanhas (só com conta): as que a pessoa cadastrou e os picos das viagens, do mais alto ao mais baixo. */
export default function Peaks() {
  const { t } = useI18n()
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
        <LoginGate title={t('peaks.gate.title')} text={t('peaks.gate.text')}>
          <PeaksBody />
        </LoginGate>
        <SiteFooter />
      </main>
    </div>
  )
}

interface Draft {
  name: string
  place: string
  date: string
  altitude: string
  coord?: [number, number]
}
const EMPTY: Draft = { name: '', place: '', date: '', altitude: '' }

function SummitForm({ onSaved }: { onSaved: (s: Summit) => void }) {
  const { t } = useI18n()
  const auth = useAuth()
  const [d, setD] = useState<Draft>(EMPTY)
  const [busy, setBusy] = useState<'alt' | 'save' | undefined>()
  const [err, setErr] = useState(false)

  const pick = async (p: Place) => {
    setD((x) => ({ ...x, name: p.name, place: p.detail ?? '', coord: p.coord }))
    setBusy('alt')
    const alt = await elevationOf(p.coord).catch(() => undefined)
    setBusy(undefined)
    if (alt !== undefined) setD((x) => (x.name === p.name && !x.altitude ? { ...x, altitude: String(alt) } : x))
  }

  const save = async () => {
    const uid = auth.account?.uid
    if (!uid || !d.name.trim()) return
    setBusy('save')
    setErr(false)
    try {
      const alt = d.altitude.trim() ? Number(d.altitude.replace(',', '.')) : undefined
      const s = await saveSummit(uid, { name: d.name, place: d.place, date: d.date || undefined, altitude: alt, coord: d.coord })
      onSaved(s)
      setD(EMPTY)
    } catch {
      setErr(true)
    } finally {
      setBusy(undefined)
    }
  }

  return (
    <section className="card summit-form">
      <h3>{t('peaks.add.title')}</h3>
      <p className="small muted">{t('peaks.add.hint')}</p>
      <SearchBox onPick={pick} placeholder={t('peaks.add.search')} mountainsFirst />
      <div className="summit-fields">
        <label>
          <span className="small muted">{t('peaks.add.name')}</span>
          <input value={d.name} maxLength={120} onChange={(e) => setD({ ...d, name: e.target.value })} />
        </label>
        <label>
          <span className="small muted">{t('peaks.add.place')}</span>
          <input value={d.place} maxLength={160} onChange={(e) => setD({ ...d, place: e.target.value })} />
        </label>
        <label>
          <span className="small muted">{t('peaks.add.date')}</span>
          <input type="date" value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} />
        </label>
        <label>
          <span className="small muted">{busy === 'alt' ? t('peaks.add.altLoading') : t('peaks.add.altitude')}</span>
          <input inputMode="numeric" value={d.altitude} placeholder="m" onChange={(e) => setD({ ...d, altitude: e.target.value.replace(/[^\d.,-]/g, '') })} />
        </label>
      </div>
      {err && <p className="small error-text">{t('peaks.add.error')}</p>}
      <button className="btn btn-primary" onClick={save} disabled={!d.name.trim() || busy === 'save'}>
        <Icon name="plus" />
        {t('peaks.add.save')}
      </button>
    </section>
  )
}

function PeaksBody() {
  const { t, locale } = useI18n()
  const auth = useAuth()
  const uid = auth.account?.uid
  const [summits, setSummits] = useState<Summit[]>([])
  const reload = useCallback(() => {
    if (uid)
      listSummits(uid)
        .then(setSummits)
        .catch(() => setSummits([]))
  }, [uid])
  useEffect(reload, [reload])
  const remove = async (id: string) => {
    if (!uid) return
    await deleteSummit(uid, id).catch(() => {})
    setSummits((l) => l.filter((x) => x.id !== id))
  }
  const [trips, setTrips] = useState<Trip[]>()
  useEffect(() => {
    listTrips()
      .then(setTrips)
      .catch(() => setTrips([]))
  }, [])

  const peaks = useMemo(() => {
    const m = new Map<string, Peak>()
    for (const sm of summits) {
      const p = m.get(sm.name) ?? { name: sm.name, detail: sm.place, visits: 0, trips: [] }
      p.visits++
      p.summitId ??= sm.id
      p.detail ??= sm.place
      p.altitude = Math.max(p.altitude ?? 0, sm.altitude ?? 0) || undefined
      if (sm.date && (!p.first || sm.date < p.first)) p.first = sm.date
      m.set(sm.name, p)
    }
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
  }, [trips, summits])

  const max = Math.max(1, ...peaks.map((p) => p.altitude ?? 0))
  const sum = peaks.reduce((a, p) => a + (p.altitude ?? 0), 0)

  return (
    <>
      <SummitForm onSaved={(x) => setSummits((l) => [...l, x])} />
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
                {p.summitId && (
                  <button className="btn btn-icon btn-ghost" aria-label={t('peaks.remove')} onClick={() => remove(p.summitId!)}>
                    <Icon name="trash" />
                  </button>
                )}
              </li>
            ))}
          </ol>
        </>
      )}
    </>
  )
}
