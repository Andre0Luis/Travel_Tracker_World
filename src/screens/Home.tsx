import { track } from '../cloud/stats'
import { ShareApp } from '../components/ShareApp'
import { useEffect, useMemo, useRef, useState } from 'react'
import { LANGS, useI18n, type Key, type Lang } from '../i18n'
import { emptyTrip, newId, type Trip } from '../model/types'
import { deleteTrip, exportBackup, importBackup, listTrips, saveTrip } from '../storage/db'
import { go, href } from '../router'
import { Icon, TransportIcon } from '../components/Icons'
import { Logo, Symbol } from '../components/Logo'
import { TripThumb } from '../components/TripThumb'
import { formatDate } from '../anim/overlay'
import { SiteFooter } from '../components/SiteFooter'
import { DEMO_ID, demoTrip } from '../model/demo'
import { attachDemoMedia, DEMO_NOTE_KEYS } from '../model/demoMedia'
import { buildMagicLink } from '../model/magicLink'
import { InstallButton } from '../components/InstallButton'
import { useAuth } from '../cloud/auth'
import { distanceKm } from '../geo/geo'

function useNarrow(q = '(max-width: 600px)') {
  const [m, setM] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const mq = window.matchMedia(q)
    const on = () => setM(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [q])
  return m
}

export function LangSelect() {
  const { lang, setLang, t } = useI18n()
  const narrow = useNarrow()
  return (
    <label>
      <span className="sr-only">{t('lang.label')}</span>
      <select className="lang" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
        {LANGS.map((l) => (
          <option key={l.id} value={l.id}>
            {l.flag} {narrow ? l.id.toUpperCase() : l.label}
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

/** Nome da viagem no card: toque para renomear ali mesmo. Enter salva, Esc cancela. */
function CardTitle({ trip, onSave }: { trip: Trip; onSave: (title: string) => void }) {
  const { t } = useI18n()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(trip.title)
  const done = useRef(false)
  const start = () => {
    setValue(trip.title)
    done.current = false
    setEditing(true)
  }
  const finish = (save: boolean) => {
    if (done.current) return
    done.current = true
    setEditing(false)
    const v = value.trim().slice(0, 120)
    if (save && v && v !== trip.title) onSave(v)
  }
  if (editing)
    return (
      <input
        className="card-title-input"
        value={value}
        maxLength={120}
        autoFocus
        aria-label={t('home.rename')}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') finish(true)
          else if (e.key === 'Escape') finish(false)
        }}
      />
    )
  return (
    <h3>
      <button type="button" className="card-title" onClick={start} data-tip={t('home.rename')}>
        <span>{trip.title}</span>
        <Icon name="edit" />
      </button>
    </h3>
  )
}

function AccountButton() {
  const { t } = useI18n()
  const auth = useAuth()
  if (!auth.enabled) return null
  const a = auth.registered ? auth.account : null
  return (
    <a
      className={`btn btn-small account-btn ${a ? 'btn-ghost' : 'btn-primary signin-btn'}`}
      href={href({ name: 'account' })}
      aria-label={a ? t('account.title') : t('account.signin')}
      data-tip={a ? undefined : t('account.cta.tip')}
    >
      {a?.photo ? <img className="avatar sm" src={a.photo} alt="" referrerPolicy="no-referrer" /> : <Icon name="user" />}
      <span className={a ? 'hide-sm' : 'hide-xs'}>{a ? (a.name?.split(' ')[0] ?? t('account.title')) : t('account.signin')}</span>
    </a>
  )
}

const SIGNIN_CTA_HIDDEN = 'ttw.signinCta.hidden'

/** Convite em destaque para entrar, enquanto a pessoa não tem conta. */
function SignInCta() {
  const { t } = useI18n()
  const auth = useAuth()
  const [hidden, setHidden] = useState(() => !!sessionStorage.getItem(SIGNIN_CTA_HIDDEN))
  if (!auth.enabled || auth.registered || hidden) return null
  return (
    <section className="signin-cta" aria-label={t('account.signin')}>
      <span className="cta-icon">
        <Icon name="user" />
      </span>
      <div className="cta-text">
        <strong>{t('account.cta.title')}</strong>
        <span>{t('account.why')}</span>
      </div>
      <a className="btn btn-primary" href={href({ name: 'account' })}>
        {t('account.cta.button')}
      </a>
      <button
        className="btn btn-icon btn-ghost cta-close"
        aria-label={t('account.cta.later')}
        onClick={() => {
          sessionStorage.setItem(SIGNIN_CTA_HIDDEN, '1')
          setHidden(true)
        }}
      >
        <Icon name="close" />
      </button>
    </section>
  )
}

function tripKm(trip: Trip): number {
  let km = 0
  for (let i = 0; i < trip.stops.length - 1; i++) {
    const l = trip.legs[i]
    km += !l?.straight && l?.route?.km ? l.route.km : distanceKm(trip.stops[i].coord, trip.stops[i + 1].coord)
  }
  return km
}
const peaksOf = (trip: Trip) => new Set(trip.stops.filter((x) => x.kind === 'mountain').map((x) => x.name)).size

const WELCOME_DONE = 'ttw.welcome.done'
const DEMO_SEEDED = 'ttw.demo.seeded'
const DEMO_MEDIA = 'ttw.demo.media'

export default function Home() {
  const { t, locale } = useI18n()
  const auth = useAuth()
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
      // O exemplo ganha fotos e um vídeo nas paradas (também para quem já tinha o exemplo).
      const ex = list.find((tr) => tr.id === DEMO_ID)
      if (ex && !localStorage.getItem(DEMO_MEDIA)) {
        localStorage.setItem(DEMO_MEDIA, '1')
        await saveTrip(await attachDemoMedia(ex, demoNotes()))
        setTrips(await listTrips().catch(() => list))
      }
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
    track('trip_new')
    await saveTrip(trip)
    go({ name: 'editor', id: trip.id })
  }

  const demoNotes = () => Object.fromEntries(DEMO_NOTE_KEYS.map((k) => [k, t(`demo.note.${k}` as Key)]))

  const tryDemo = async () => {
    const trip = await attachDemoMedia(demoTrip(t('home.demo.title')), demoNotes())
    await saveTrip(trip)
    closeWelcome()
    go({ name: 'editor', id: trip.id, sheet: 'preview' })
  }

  // Link mágico com as paradas (sem fotos): o amigo abre e a viagem aparece pronta.
  const shareLink = async (trip: Trip) => {
    const base = location.origin + location.pathname
    const url = buildMagicLink(base, {
      title: trip.title,
      stops: trip.stops.map((s, i) => ({
        name: s.name,
        coord: s.coord,
        transport: i ? trip.legs[i - 1]?.transport : undefined,
        mountain: s.kind === 'mountain',
        altitude: s.altitude,
        date: s.date,
      })),
    })
    try {
      if (navigator.share) await navigator.share({ title: trip.title, url })
      else {
        await navigator.clipboard.writeText(url)
        setToast(t('home.shareLink.copied'))
      }
    } catch {
      /* cancelado */
    }
  }

  const poster = async (trip: Trip) => {
    setToast(t('home.poster.making'))
    const { tripPoster } = await import('../map/snapshot')
    const blob = await tripPoster(trip, locale).catch(() => undefined)
    if (!blob) return setToast(t('home.poster.error'))
    const file = new File([blob], `${trip.title.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40) || 'roteiro'}.png`, { type: 'image/png' })
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: trip.title })
      else download(file, file.name)
    } catch {
      download(file, file.name)
    }
    setToast(undefined)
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

  const stats = useMemo(() => {
    if (!trips?.length) return null
    const peaks = new Set<string>()
    let stops = 0
    let km = 0
    for (const tr of trips) {
      stops += new Set(tr.stops.map((x) => x.name)).size
      tr.stops.forEach((x) => x.kind === 'mountain' && peaks.add(x.name))
      km += tripKm(tr)
    }
    return { trips: trips.length, stops, peaks: peaks.size, km }
  }, [trips])

  // Busca, filtro e ordem da lista.
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'mountain' | 'google'>('all')
  const [sort, setSort] = useState<'recent' | 'date' | 'name' | 'km'>('recent')
  const visible = useMemo(() => {
    if (!trips) return trips
    const q = query
      .trim()
      .toLocaleLowerCase(locale)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
    const plain = (s: string) => s.toLocaleLowerCase(locale).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    const firstDate = (tr: Trip) => tr.stops.map((s) => s.date).filter(Boolean).sort()[0] ?? ''
    const out = trips.filter((tr) => {
      if (filter === 'mountain' && !tr.stops.some((s) => s.kind === 'mountain')) return false
      if (filter === 'google' && tr.source !== 'google') return false
      if (!q) return true
      return plain(tr.title).includes(q) || tr.stops.some((s) => plain(s.name + ' ' + (s.detail ?? '')).includes(q))
    })
    if (sort === 'name') out.sort((a, b) => a.title.localeCompare(b.title, locale))
    else if (sort === 'km') out.sort((a, b) => tripKm(b) - tripKm(a))
    else if (sort === 'date') out.sort((a, b) => firstDate(b).localeCompare(firstDate(a)))
    return out
  }, [trips, query, filter, sort, locale])

  // Contagem regressiva: a próxima parada com data no futuro.
  const next = useMemo(() => {
    if (!trips) return null
    const today = new Date()
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    let best: { trip: Trip; name: string; date: string } | null = null
    for (const tr of trips)
      for (const s of tr.stops) if (s.date && s.date >= iso && (!best || s.date < best.date)) best = { trip: tr, name: s.name, date: s.date }
    if (!best) return null
    const days = Math.round((Date.parse(best.date + 'T00:00:00') - Date.parse(iso + 'T00:00:00')) / 86400000)
    return { ...best, days }
  }, [trips])

  const gpx = async (trip: Trip) => {
    const { tripToGpx, gpxFileName } = await import('../export/gpx')
    download(new Blob([tripToGpx(trip)], { type: 'application/gpx+xml' }), gpxFileName(trip))
  }

  const first = auth.registered ? auth.account?.name?.split(' ')[0] : undefined
  const hour = new Date().getHours()
  const hello = t(hour < 12 ? 'home.hello.morning' : hour < 18 ? 'home.hello.afternoon' : 'home.hello.evening')
  const greeting = first ? `${hello}, ${first}` : hello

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
        <a className="logo-link" href={href({ name: 'home' })} aria-label="Travel Tracker World" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          <Logo />
        </a>
        <span className="spacer" />
        <a className="btn btn-small btn-ghost donate-btn" href={href({ name: 'donate' })} aria-label={t('footer.donate')} data-tip={t('donate.tip')}>
          <Icon name="heart" />
          <span className="hide-md">{t('footer.donate')}</span>
        </a>
        <ShareApp compact />
        <a className="btn btn-small btn-ghost" href={href({ name: 'help' })} aria-label={t('footer.help')} data-tip={t('footer.help')}>
          <Icon name="info" />
          <span className="hide-sm">{t('home.help')}</span>
        </a>
        <AccountButton />
        <LangSelect />
      </header>
      {toast && <div className="toast">{toast}</div>}
      <main className="container">
        <section className="hero">
          <p className="hero-kicker">{greeting}</p>
          <h1>{t('home.title')}</h1>
          <p className="muted hero-sub">{t('home.subtitle')}</p>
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

        <SignInCta />

        <section className="quick" aria-label={t('home.quick')}>
          <button className="quick-tile primary" onClick={create}>
            <span className="qi">
              <Icon name="plus" />
            </span>
            <span className="qt">{t('home.new')}</span>
            <span className="qd">{t('home.new.desc')}</span>
          </button>
          <a className="quick-tile" href={href({ name: 'import' })} data-tip={t('tip.import')}>
            <span className="qi">
              <Icon name="upload" />
            </span>
            <span className="qt">{t('home.import')}</span>
            <span className="qd">{t('home.import.desc')}</span>
          </a>
          <a className="quick-tile" href={href({ name: 'create', query: '' })} data-tip={t('tip.ai')}>
            <span className="qi">
              <Icon name="sparkles" />
            </span>
            <span className="qt">{t('home.ai')}</span>
            <span className="qd">{t('home.ai.desc')}</span>
          </a>
          {demo ? (
            <a className="quick-tile" href={href({ name: 'editor', id: demo.id, sheet: 'preview' })}>
              <span className="qi">
                <Icon name="play" />
              </span>
              <span className="qt">{t('home.welcome.watch')}</span>
              <span className="qd">{t('home.demo.desc')}</span>
            </a>
          ) : (
            <button className="quick-tile" onClick={tryDemo}>
              <span className="qi">
                <Icon name="mountain" />
              </span>
              <span className="qt">{t('home.demo')}</span>
              <span className="qd">{t('home.demo.desc')}</span>
            </button>
          )}
        </section>

        {stats && (
          <section className="stats" aria-label={t('home.stats')}>
            <div className="hstat">
              <strong>{stats.trips.toLocaleString(locale)}</strong>
              <span>{t('home.stats.trips')}</span>
            </div>
            <div className="hstat">
              <strong>{stats.stops.toLocaleString(locale)}</strong>
              <span>{t('home.stats.places')}</span>
            </div>
            <div className="hstat">
              <strong>{stats.peaks.toLocaleString(locale)}</strong>
              <span>{t('home.stats.peaks')}</span>
            </div>
            <div className="hstat">
              <strong>{Math.round(stats.km).toLocaleString(locale)}</strong>
              <span>{t('home.stats.km')}</span>
            </div>
          </section>
        )}

        {next && (
          <a className="countdown card" href={href({ name: 'editor', id: next.trip.id })} data-tip={t('tip.countdown')}>
            <span className="cd-num">{next.days === 0 ? '🎒' : next.days}</span>
            <span className="cd-text">
              <strong>
                {next.days === 0
                  ? t('home.countdown.today', { place: next.name })
                  : next.days === 1
                    ? t('home.countdown.one', { place: next.name })
                    : t('home.countdown', { n: next.days, place: next.name })}
              </strong>
              <span className="muted small">
                {next.trip.title} · {formatDate(next.date, locale)}
              </span>
            </span>
          </a>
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
          <nav className="explore" aria-label={t('home.explore')}>
            <a className="chip" href={href({ name: 'worldmap' })} data-tip={t('tip.worldmap')}>
              <Icon name="globe" /> {t('worldmap.title')}
            </a>
            <a className="chip" href={href({ name: 'peaks' })} data-tip={t('tip.peaks')}>
              <Icon name="mountain" /> {t('peaks.title')}
            </a>
            <InstallButton />
          </nav>
        )}
        {trips && trips.length > 0 && <h2 className="section-title">{t('home.list')}</h2>}
        {trips && trips.length > 3 && (
          <div className="list-tools">
            <label className="search">
              <span className="sr-only">{t('home.search')}</span>
              <input type="search" value={query} placeholder={t('home.search')} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <div className="chip-row">
              {(['all', 'mountain', 'google'] as const).map((f) => (
                <button key={f} className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)} data-tip={t(`tip.filter.${f}`)}>
                  {f === 'mountain' && <Icon name="mountain" />} {t(`home.filter.${f}`)}
                </button>
              ))}
              <label>
                <span className="sr-only">{t('home.sort')}</span>
                <select className="sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
                  {(['recent', 'date', 'name', 'km'] as const).map((k) => (
                    <option key={k} value={k}>
                      {t(`home.sort.${k}`)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        )}
        {visible && trips && trips.length > 0 && visible.length === 0 && <p className="muted">{t('home.search.none')}</p>}
        {visible && visible.length > 0 && (
          <section className="trip-grid">
            {visible.map((trip) => (
              <article key={trip.id} className="card trip-card">
                <a className="thumb" href={href({ name: 'editor', id: trip.id })} aria-label={trip.title} data-tip={t('tip.thumb')}>
                  <TripThumb trip={trip} />
                </a>
                <div className="body">
                  <CardTitle
                    trip={trip}
                    onSave={async (title) => {
                      await saveTrip({ ...trip, title, updatedAt: Date.now() })
                      refresh()
                    }}
                  />
                  <span className="muted small">
                    {trip.stops.length === 1 ? t('home.stops.one') : t('home.stops', { n: trip.stops.length })}
                    {dates(trip) ? ` · ${dates(trip)}` : ''}
                  </span>
                  <div className="trip-meta">
                    {[...new Set(trip.legs.map((l) => l.transport))].map((tr) => (
                      <span key={tr} className="meta-pill" title={t(`transport.${tr}`)}>
                        <TransportIcon t={tr} />
                      </span>
                    ))}
                    {peaksOf(trip) > 0 && (
                      <span className="meta-pill text">
                        <Icon name="mountain" /> {peaksOf(trip)}
                      </span>
                    )}
                    {tripKm(trip) > 0 && <span className="meta-pill text">{Math.round(tripKm(trip)).toLocaleString(locale)} km</span>}
                  </div>
                  <div className="row">
                    <a className="btn btn-small" href={href({ name: 'editor', id: trip.id })}>
                      <Icon name="edit" /> {t('home.edit')}
                    </a>
                    <button className="btn btn-small btn-ghost" onClick={() => duplicate(trip)} aria-label={t('home.duplicate')} title={t('home.duplicate')}>
                      <Icon name="copy" />
                    </button>
                    <button className="btn btn-small btn-ghost" onClick={() => shareLink(trip)} aria-label={t('home.shareLink')} title={t('home.shareLink')}>
                      <Icon name="share" />
                    </button>
                    <button className="btn btn-small btn-ghost" onClick={() => poster(trip)} aria-label={t('home.poster')} title={t('home.poster')}>
                      <Icon name="image" />
                    </button>
                    {trip.stops.length > 1 && (
                      <button className="btn btn-small btn-ghost" onClick={() => gpx(trip)} aria-label={t('home.gpx')} title={t('home.gpx')}>
                        <Icon name="route" />
                      </button>
                    )}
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
          <button className="btn btn-small" data-tip={t('tip.backup.export')} onClick={async () => download(await exportBackup(), `travel-tracker-world-backup-${new Date().toISOString().slice(0, 10)}.json`)}>
            <Icon name="download" /> {t('home.backup.export')}
          </button>
          <button className="btn btn-small" data-tip={t('tip.backup.import')} onClick={() => fileRef.current?.click()}>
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
