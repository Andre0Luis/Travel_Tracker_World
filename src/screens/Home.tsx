import { useEffect, useRef, useState } from 'react'
import { LANGS, useI18n, type Lang } from '../i18n'
import { emptyTrip, newId, type Trip } from '../model/types'
import { deleteTrip, exportBackup, importBackup, listTrips, saveTrip } from '../storage/db'
import { go, href } from '../router'
import { Icon } from '../components/Icons'
import { Logo, Symbol } from '../components/Logo'
import { TripThumb } from '../components/TripThumb'
import { formatDate } from '../anim/overlay'
import { SiteFooter } from '../components/SiteFooter'
import { DEMO_ID, demoTrip } from '../model/demo'
import { useAuth } from '../cloud/auth'

export function LangSelect() {
  const { lang, setLang, t } = useI18n()
  return (
    <label>
      <span className="sr-only">{t('lang.label')}</span>
      <select className="lang" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
        {LANGS.map((l) => (
          <option key={l.id} value={l.id}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  )
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

function AccountButton() {
  const { t } = useI18n()
  const auth = useAuth()
  if (!auth.enabled) return null
  const a = auth.registered ? auth.account : null
  return (
    <a className="btn btn-small btn-ghost account-btn" href={href({ name: 'account' })} aria-label={t('account.title')}>
      {a?.photo ? <img className="avatar sm" src={a.photo} alt="" referrerPolicy="no-referrer" /> : <Icon name="user" />}
      <span className="hide-sm">{a ? (a.name?.split(' ')[0] ?? t('account.title')) : t('account.signin')}</span>
    </a>
  )
}

const WELCOME_DONE = 'ttw.welcome.done'
const DEMO_SEEDED = 'ttw.demo.seeded'

export default function Home() {
  const { t, locale } = useI18n()
  const [trips, setTrips] = useState<Trip[] | null>(null)
  const [toast, setToast] = useState<string>()
  const fileRef = useRef<HTMLInputElement>(null)

  const [welcome, setWelcome] = useState(() => !localStorage.getItem(WELCOME_DONE))
  const refresh = () => listTrips().then(setTrips).catch(() => setTrips([]))
  useEffect(() => {
    // Primeiro acesso: já deixa o roteiro de exemplo pronto, como tutorial.
    ;(async () => {
      let list = await listTrips().catch(() => [] as Trip[])
      if (!list.length && !localStorage.getItem(DEMO_SEEDED)) {
        localStorage.setItem(DEMO_SEEDED, '1')
        await saveTrip(demoTrip(t('home.demo.title')))
        list = await listTrips().catch(() => [] as Trip[])
      }
      setTrips(list)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const closeWelcome = () => {
    localStorage.setItem(WELCOME_DONE, '1')
    setWelcome(false)
  }
  const demo = trips?.find((tr) => tr.id === DEMO_ID)
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(undefined), 3500)
    return () => clearTimeout(id)
  }, [toast])

  const create = async () => {
    const trip = emptyTrip(t('trip.untitled'))
    await saveTrip(trip)
    go({ name: 'editor', id: trip.id })
  }

  const tryDemo = async () => {
    const trip = demoTrip(t('home.demo.title'))
    await saveTrip(trip)
    closeWelcome()
    go({ name: 'editor', id: trip.id, sheet: 'preview' })
  }

  const duplicate = async (trip: Trip) => {
    // Cópia sem mídias (os arquivos ficam com a viagem original).
    const copy: Trip = {
      ...structuredClone(trip),
      id: newId(),
      title: t('home.copy', { title: trip.title }),
      createdAt: Date.now(),
      stops: trip.stops.map((s) => ({ ...s, id: newId(), media: undefined, gallery: undefined })),
    }
    await saveTrip(copy)
    refresh()
  }

  const remove = async (trip: Trip) => {
    if (!confirm(t('home.delete.confirm', { title: trip.title }))) return
    await deleteTrip(trip)
    refresh()
  }

  const restore = async (file: File) => {
    try {
      const n = await importBackup(file)
      setToast(t('home.backup.done', { n }))
      refresh()
    } catch {
      setToast(t('home.backup.error'))
    }
  }

  const dates = (trip: Trip) => {
    const ds = trip.stops.map((s) => s.date).filter(Boolean) as string[]
    if (!ds.length) return null
    ds.sort()
    const a = formatDate(ds[0], locale)
    const b = formatDate(ds[ds.length - 1], locale)
    return a === b ? a : `${a} – ${b}`
  }

  return (
    <div className="screen">
      <header className="topbar">
        <Logo />
        <span className="spacer" />
        <AccountButton />
        <LangSelect />
      </header>
      {toast && <div className="toast">{toast}</div>}
      <main className="container">
        <section className="hero">
          <h1>{t('home.title')}</h1>
          <div className="actions">
            <button className="btn btn-primary" onClick={create}>
              <Icon name="plus" /> {t('home.new')}
            </button>
            <a className="btn" href={href({ name: 'import' })}>
              <Icon name="upload" /> {t('home.import')}
            </a>
          </div>
        </section>

        {welcome && demo && (
          <section className="welcome card" aria-labelledby="welcome-title">
            <div className="welcome-head">
              <Icon name="mountain" />
              <h2 id="welcome-title">{t('home.welcome.title')}</h2>
              <button className="icon-btn" onClick={closeWelcome} aria-label={t('home.welcome.close')}>
                ×
              </button>
            </div>
            <p className="muted">{t('home.welcome.body')}</p>
            <ol className="welcome-steps">
              <li>{t('home.welcome.step1')}</li>
              <li>{t('home.welcome.step2')}</li>
              <li>{t('home.welcome.step3')}</li>
              <li>{t('home.welcome.step4')}</li>
            </ol>
            <div className="actions">
              <a className="btn btn-primary" href={href({ name: 'editor', id: demo.id, sheet: 'preview' })} onClick={closeWelcome}>
                <Icon name="play" /> {t('home.welcome.watch')}
              </a>
              <a className="btn" href={href({ name: 'editor', id: demo.id })} onClick={closeWelcome}>
                {t('home.welcome.open')}
              </a>
            </div>
          </section>
        )}

        {trips && trips.length === 0 && (
          <section className="empty card">
            <Symbol />
            <h2>{t('home.empty.title')}</h2>
            <p className="muted">{t('home.empty.body')}</p>
            <button className="btn" onClick={tryDemo}>
              <Icon name="mountain" /> {t('home.demo')}
            </button>
          </section>
        )}

        {trips && trips.length > 0 && (
          <section className="trip-grid">
            {trips.map((trip) => (
              <article key={trip.id} className="card trip-card">
                <a className="thumb" href={href({ name: 'editor', id: trip.id })} aria-label={trip.title}>
                  <TripThumb trip={trip} />
                </a>
                <div className="body">
                  <h3>{trip.title}</h3>
                  <span className="muted small">
                    {trip.stops.length === 1 ? t('home.stops.one') : t('home.stops', { n: trip.stops.length })}
                    {dates(trip) ? ` · ${dates(trip)}` : ''}
                  </span>
                  <div className="row">
                    <a className="btn btn-small" href={href({ name: 'editor', id: trip.id })}>
                      <Icon name="edit" /> {t('home.edit')}
                    </a>
                    <button className="btn btn-small btn-ghost" onClick={() => duplicate(trip)}>
                      <Icon name="copy" /> {t('home.duplicate')}
                    </button>
                    <span className="spacer" style={{ flex: 1 }} />
                    <button className="btn btn-small btn-ghost btn-danger btn-icon" onClick={() => remove(trip)} aria-label={t('home.delete')} title={t('home.delete')}>
                      <Icon name="trash" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}

        <div className="footer-tools">
          <span className="muted small privacy">{t('home.privacy')}</span>
          <button className="btn btn-small" onClick={async () => download(await exportBackup(), `travel-tracker-world-backup-${new Date().toISOString().slice(0, 10)}.json`)}>
            <Icon name="download" /> {t('home.backup.export')}
          </button>
          <button className="btn btn-small" onClick={() => fileRef.current?.click()}>
            <Icon name="upload" /> {t('home.backup.import')}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) restore(f)
              e.target.value = ''
            }}
          />
        </div>
        <SiteFooter />
      </main>
    </div>
  )
}
