import { useEffect, useMemo, useRef, useState } from 'react'
import { useI18n } from '../i18n'
import { href, go } from '../router'
import { Icon, TransportIcon } from '../components/Icons'
import { distanceKm } from '../geo/geo'
import { reversePlace } from '../geo/search'
import { readTimelineFile, type TimelineData } from '../import/googleTimeline'
import { AWAY_KM, clusterPlaces, detectTrips, mergeTrips, splitTrip, type DetectedTrip, type PlaceCluster } from '../import/detectTrips'
import { DEFAULT_STYLE, newId, type LngLat, type Trip } from '../model/types'
import { saveTrip } from '../storage/db'
import { SiteFooter } from '../components/SiteFooter'
import { formatDate } from '../anim/overlay'
import { AWAY_OPTIONS, DAYS_OPTIONS, DEFAULT_FILTERS, farthestKm, passes, yearsIn, type TransportFilter, type TripFilters } from '../import/filters'

type Phase = { k: 'pick' } | { k: 'reading' } | { k: 'error'; msg: string } | { k: 'review' }

const key = (c: LngLat) => `${c[0].toFixed(2)},${c[1].toFixed(2)}`
const isoDay = (ms: number) => {
  const d = new Date(ms)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

export default function Import() {
  const { t, locale } = useI18n()
  const [phase, setPhase] = useState<Phase>({ k: 'pick' })
  const [data, setData] = useState<TimelineData | null>(null)
  const [homeIdx, setHomeIdx] = useState(0)
  const [trips, setTrips] = useState<DetectedTrip[]>([])
  const [selected, setSelected] = useState<boolean[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [naming, setNaming] = useState<{ done: number; total: number } | null>(null)
  const [over, setOver] = useState(false)
  const [awayKm, setAwayKm] = useState(AWAY_KM)
  const [filters, setFilters] = useState<TripFilters>(DEFAULT_FILTERS)
  const [showFilters, setShowFilters] = useState(true)
  const fileRef = useRef<HTMLInputElement>(null)

  const clusters: PlaceCluster[] = useMemo(() => (data ? clusterPlaces(data.visits).slice(0, 6) : []), [data])
  const home = clusters[homeIdx]?.coord

  useEffect(() => {
    if (!data || !home) return
    const found = detectTrips(data, home, awayKm)
    setTrips(found)
    setSelected(found.map(() => true))
  }, [data, home, awayKm])

  const visible = useMemo(() => trips.map((tr) => passes(tr, filters)), [trips, filters])
  const years = useMemo(() => yearsIn(trips), [trips])
  const setF = (patch: Partial<TripFilters>) => setFilters((f) => ({ ...f, ...patch }))
  const toggleYear = (y: number) =>
    setFilters((f) => {
      const all = f.years.length ? f.years : []
      return { ...f, years: all.includes(y) ? all.filter((x) => x !== y) : [...all, y] }
    })
  const selectVisible = (on: boolean) => setSelected((sel) => sel.map((x, i) => (visible[i] ? on : x)))

  // Nomes das cidades: só as coordenadas das paradas saem do aparelho, uma de cada vez.
  const wanted = useMemo(() => {
    const set = new Map<string, LngLat>()
    for (const c of clusters) set.set(key(c.coord), c.coord)
    trips.forEach((tr, i) => {
      if (visible[i]) for (const s of tr.stops) set.set(key(s.coord), s.coord)
    })
    return set
  }, [clusters, trips, visible])

  useEffect(() => {
    const todo = [...wanted].filter(([k]) => !(k in names))
    if (!todo.length) return
    let alive = true
    ;(async () => {
      let done = wanted.size - todo.length
      setNaming({ done, total: wanted.size })
      for (const [k, c] of todo) {
        if (!alive) return
        let name = ''
        try {
          name = (await reversePlace(c, locale))?.name ?? ''
        } catch {
          /* sem nome: a pessoa pode corrigir no editor */
        }
        if (!alive) return
        setNames((n) => ({ ...n, [k]: name }))
        setNaming({ done: ++done, total: wanted.size })
        await new Promise((r) => setTimeout(r, 200))
      }
      setNaming(null)
    })()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, locale])

  const nameOf = (c: LngLat, hint?: string) => names[key(c)] || hint || t('import.unknownPlace')

  const read = async (file: File) => {
    setPhase({ k: 'reading' })
    try {
      const d = await readTimelineFile(file)
      if (!d.visits.length) throw new Error('no visits')
      setData(d)
      setHomeIdx(0)
      setPhase({ k: 'review' })
    } catch (e) {
      setPhase({ k: 'error', msg: (e as Error).message })
    }
  }

  const tripTitle = (tr: DetectedTrip) => {
    const away = tr.stops.filter((s) => !s.isHome)
    const far = away.reduce((a, b) => (home && distanceKm(b.coord, home) > distanceKm(a.coord, home) ? b : a), away[0])
    return t('import.trip.title', { city: far ? nameOf(far.coord, far.hint) : '' })
  }

  const confirm = async () => {
    const now = Date.now()
    for (let i = 0; i < trips.length; i++) {
      if (!selected[i] || !visible[i]) continue
      const tr = trips[i]
      const trip: Trip = {
        id: newId(),
        title: tripTitle(tr),
        createdAt: now,
        updatedAt: now,
        source: 'google',
        style: { ...DEFAULT_STYLE },
        stops: tr.stops.map((s) => ({ id: newId(), name: nameOf(s.coord, s.hint), coord: s.coord, date: isoDay(s.start) })),
        legs: tr.legs.map((transport) => ({ transport })),
      }
      await saveTrip(trip)
    }
    go({ name: 'home' })
  }

  const count = selected.filter((x, i) => x && visible[i]).length
  const shown = visible.filter(Boolean).length

  return (
    <div className="screen">
      <header className="topbar">
        <a className="btn btn-ghost back-btn" href={href({ name: 'home' })} aria-label={t('editor.back')}>
          <Icon name="back" />
          <span className="back-label">{t('editor.back')}</span>
        </a>
        <h2 style={{ fontSize: 18 }}>{t('import.title')}</h2>
      </header>
      <main className="container" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {(phase.k === 'pick' || phase.k === 'error' || phase.k === 'reading') && (
          <>
            <p>{t('import.intro')}</p>
            <ol className="steps">
              <li>{t('import.android')}</li>
              <li>{t('import.iphone')}</li>
              <li>{t('import.takeout')}</li>
            </ol>
            <div
              className={`dropzone${over ? ' over' : ''}`}
              onDragOver={(e) => {
                e.preventDefault()
                setOver(true)
              }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => {
                e.preventDefault()
                setOver(false)
                const f = e.dataTransfer.files[0]
                if (f) read(f)
              }}
            >
              <button className="btn btn-primary" disabled={phase.k === 'reading'} onClick={() => fileRef.current?.click()}>
                <Icon name="upload" /> {t('import.pick')}
              </button>
              <span className="muted small">{phase.k === 'reading' ? t('import.reading') : t('import.drop')}</span>
              <input
                ref={fileRef}
                type="file"
                accept=".json,.zip,application/json,application/zip"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) read(f)
                  e.target.value = ''
                }}
              />
            </div>
            {phase.k === 'error' && <p style={{ color: 'var(--danger)' }}>{t('import.error', { msg: phase.msg })}</p>}
          </>
        )}

        {phase.k === 'review' && (
          <>
            <label>
              <span className="field-label">{t('import.home')}</span>
              <select className="lang" style={{ fontSize: 16 }} value={homeIdx} onChange={(e) => setHomeIdx(Number(e.target.value))}>
                {clusters.map((c, i) => (
                  <option key={i} value={i}>
                    {nameOf(c.coord, c.name)}
                  </option>
                ))}
              </select>
            </label>
            {naming && <p className="muted small">{t('import.naming', naming)}</p>}
            <section className="card filters">
              <button type="button" className="filters-head" aria-expanded={showFilters} onClick={() => setShowFilters((v) => !v)}>
                <Icon name="filter" /> <strong>{t('import.filters')}</strong>
                <span className="muted small">{t('import.filters.shown', { n: shown, total: trips.length })}</span>
              </button>
              {showFilters && (
                <div className="filters-body">
                  <div>
                    <span className="field-label">{t('import.filters.away')}</span>
                    <div className="chip-row">
                      {AWAY_OPTIONS.map((km) => (
                        <button key={km} type="button" className="chip" aria-pressed={awayKm === km} onClick={() => setAwayKm(km)}>
                          {km.toLocaleString(locale)} km
                        </button>
                      ))}
                    </div>
                  </div>
                  {years.length > 1 && (
                    <div>
                      <span className="field-label">{t('import.filters.years')}</span>
                      <div className="chip-row">
                        <button type="button" className="chip" aria-pressed={!filters.years.length} onClick={() => setF({ years: [] })}>
                          {t('import.filters.all')}
                        </button>
                        {years.map(({ year, n }) => (
                          <button key={year} type="button" className="chip" aria-pressed={filters.years.includes(year)} onClick={() => toggleYear(year)}>
                            {year} <span className="muted">{n}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div>
                    <span className="field-label">{t('import.filters.days')}</span>
                    <div className="chip-row">
                      {DAYS_OPTIONS.map((d) => (
                        <button key={d} type="button" className="chip" aria-pressed={filters.minDays === d} onClick={() => setF({ minDays: d })}>
                          {d === 0 ? t('import.filters.transport.any') : t('import.filters.daysMin', { n: d })}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="field-label">{t('import.filters.transport')}</span>
                    <div className="chip-row">
                      {(['any', 'plane', 'ground'] as TransportFilter[]).map((k) => (
                        <button key={k} type="button" className="chip" aria-pressed={filters.transport === k} onClick={() => setF({ transport: k })}>
                          {t(`import.filters.transport.${k}`)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="field-label">{t('import.filters.stops')}</span>
                    <div className="chip-row">
                      {[1, 2, 3].map((n) => (
                        <button key={n} type="button" className="chip" aria-pressed={filters.minStops === n} onClick={() => setF({ minStops: n })}>
                          {n === 1 ? t('import.filters.transport.any') : t('import.filters.stopsMin', { n })}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </section>
            {trips.length === 0 ? (
              <p>{t('import.none', { km: awayKm })}</p>
            ) : (
              <>
                <div className="found-head">
                  <div>
                    <h3>{t('import.found', { n: shown })}</h3>
                    <p className="muted small">{t('import.select')}</p>
                  </div>
                  <div className="row-gap">
                    <button type="button" className="btn btn-small btn-ghost" onClick={() => selectVisible(true)}>
                      {t('import.selectAll')}
                    </button>
                    <button type="button" className="btn btn-small btn-ghost" onClick={() => selectVisible(false)}>
                      {t('import.selectNone')}
                    </button>
                  </div>
                </div>
                {shown === 0 && <p className="muted">{t('import.filters.empty')}</p>}
                <ul className="found">
                  {trips.map((tr, i) => {
                    if (!visible[i]) return null
                    const days = Math.max(1, Math.round((tr.end - tr.start) / 86_400_000))
                    const km = home ? Math.round(farthestKm(tr, home)) : 0
                    return (
                      <li key={i} className="card">
                        <input
                          type="checkbox"
                          checked={!!selected[i]}
                          aria-label={tripTitle(tr)}
                          onChange={(e) => setSelected((s) => s.map((x, j) => (j === i ? e.target.checked : x)))}
                        />
                        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <strong>{tripTitle(tr)}</strong>
                          <span className="muted small">
                            {formatDate(isoDay(tr.start), locale)} · {t('import.trip.days', { n: days })} · {km.toLocaleString(locale)} km
                          </span>
                          <div className="cities" style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                            {tr.stops.map((s, j) => (
                              <span key={j} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                {j > 0 && <TransportIcon t={tr.legs[j - 1]} className="icon" />}
                                {j > 0 && j < tr.stops.length - 1 ? (
                                  <button
                                    className="chip"
                                    style={{ minHeight: 30, padding: '2px 10px' }}
                                    title={t('import.split')}
                                    onClick={() => {
                                      const [a, b] = splitTrip(tr, j)
                                      setTrips((all) => [...all.slice(0, i), a, b, ...all.slice(i + 1)])
                                      setSelected((sel) => [...sel.slice(0, i), true, true, ...sel.slice(i + 1)])
                                    }}
                                  >
                                    {nameOf(s.coord, s.hint)} ✂
                                  </button>
                                ) : (
                                  <span>{nameOf(s.coord, s.hint)}</span>
                                )}
                              </span>
                            ))}
                          </div>
                          {i < trips.length - 1 && visible[i + 1] && (
                            <button
                              className="btn btn-small btn-ghost"
                              style={{ alignSelf: 'flex-start' }}
                              onClick={() => {
                                const m = mergeTrips(tr, trips[i + 1], data!.moves)
                                setTrips((all) => [...all.slice(0, i), m, ...all.slice(i + 2)])
                                setSelected((sel) => [...sel.slice(0, i), true, ...sel.slice(i + 2)])
                              }}
                            >
                              {t('import.mergeNext')}
                            </button>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
                <button className="btn btn-primary" disabled={!count} onClick={confirm}>
                  {t('import.confirm', { n: count })}
                </button>
              </>
            )}
          </>
        )}
        <SiteFooter />
      </main>
    </div>
  )
}
