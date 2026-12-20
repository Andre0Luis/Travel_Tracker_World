import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n'
import { fitGallery, galleryHasRoom, galleryOf, MAX_PHOTOS_PER_STOP, MAX_NOTE, newId, normalizeLegs, TRANSPORTS, type Stop, type StopMedia, type StopPause, type Transport, type Trip } from '../model/types'
import { deleteBlob, getBlob, getTrip, saveTrip } from '../storage/db'
import { go, href } from '../router'
import { distanceKm } from '../geo/geo'
import { roadProfile, routeKey } from '../geo/roads'
import { useRoadRoutes } from '../geo/useRoadRoutes'
import { elevationOf, searchPlaces, type Place } from '../geo/search'
import { localSuggest, mergePlaces, wikidataSuggest } from '../geo/suggest'
import { EditorMap, curvedLeg } from '../components/EditorMap'
import { Icon, TransportIcon } from '../components/Icons'
import { ingestMedia } from '../storage/mediaIngest'

const PreviewSheet = lazy(() => import('./PreviewSheet'))
const ExportSheet = lazy(() => import('./ExportSheet'))

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}

function SearchBox({ onPick }: { onPick: (p: Place) => void }) {
  const { t, locale } = useI18n()
  const [q, setQ] = useState('')
  const fq = useDebounced(q.trim(), 120)
  const dq = useDebounced(q.trim(), 350)
  const [state, setState] = useState<{ q: string; results?: Place[]; error?: boolean; submit?: boolean; loading?: boolean }>({ q: '' })
  const [open, setOpen] = useState(false)
  const localRef = useRef<{ q: string; list: Place[] }>({ q: '', list: [] })

  // A cada letra: cidades do próprio aparelho, na hora.
  useEffect(() => {
    if (fq.length < 2) return
    let alive = true
    localSuggest(fq, locale).then((list) => {
      if (!alive) return
      localRef.current = { q: fq, list }
      setState((s) => (s.q === fq && s.results && !s.loading ? { q: fq, results: mergePlaces(list, s.results) } : { q: fq, results: list, loading: true }))
    })
    return () => {
      alive = false
    }
  }, [fq, locale])

  // Logo depois: montanhas e lugares menores (Photon, ou Wikidata se o Photon estiver fora).
  useEffect(() => {
    if (dq.length < 2) return
    const ctrl = new AbortController()
    const remote = searchPlaces(dq, locale, ctrl.signal, { typing: true }).catch((e) => {
      if (ctrl.signal.aborted) throw e
      return wikidataSuggest(dq, locale, ctrl.signal)
    })
    remote
      .then((results) => {
        const local = localRef.current.q === dq ? localRef.current.list : []
        setState({ q: dq, results: mergePlaces(local, results).slice(0, 10) })
      })
      .catch((e) => {
        if ((e as Error).name === 'AbortError') return
        const local = localRef.current.q === dq ? localRef.current.list : []
        setState({ q: dq, ...(local.length ? { results: local } : { submit: true }) })
      })
    return () => ctrl.abort()
  }, [dq, locale])

  // Busca de reserva (quando o serviço principal está fora): só ao apertar Enter ou Buscar.
  const submit = () => {
    const text = q.trim()
    if (text.length < 2) return
    setOpen(true)
    setState({ q: text, loading: true })
    searchPlaces(text, locale)
      .then((results) => setState({ q: text, results }))
      .catch(() => setState({ q: text, error: true }))
  }

  // Só mostra resultados do texto que está na caixa (nunca os de uma busca anterior).
  const current = state.q === q.trim() && q.trim().length >= 2 ? state : undefined
  const pick = (p: Place) => {
    onPick(p)
    setQ('')
    setOpen(false)
  }

  return (
    <div className="search">
      <div className="search-row">
        <input
          type="search"
          value={q}
          placeholder={t('editor.search.placeholder')}
          aria-label={t('editor.search.placeholder')}
          enterKeyHint="search"
          onChange={(e) => {
            setQ(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              if (current?.results?.[0]) pick(current.results[0])
              else submit()
            }
            if (e.key === 'Escape') setOpen(false)
          }}
        />
        <button type="button" className="btn btn-small" onClick={submit} disabled={q.trim().length < 2} data-tip={t('tip.search')}>
          {t('editor.search.go')}
        </button>
      </div>
      {open && current && (
        <ul className="results card" role="listbox">
          {current.loading && !current.results?.length && <li className="msg">{t('editor.search.loading')}</li>}
          {current.submit && <li className="msg">{t('editor.search.submit')}</li>}
          {current.error && <li className="msg">{t('editor.search.error')}</li>}
          {current.results?.length === 0 && !current.loading && <li className="msg">{t('editor.search.none')}</li>}
          {current.results?.map((p, i) => (
            <li key={i}>
              <button type="button" onClick={() => pick(p)}>
                {p.kind === 'mountain' && <Icon name="mountain" />} {p.name}
                {p.detail && <span className="detail">{p.detail}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function MediaThumb({ item, onRemove, label }: { item: StopMedia; onRemove: () => void; label: string }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    let u: string | undefined
    getBlob(item.blobId).then((b) => {
      if (b) setUrl((u = URL.createObjectURL(b)))
    })
    return () => {
      if (u) URL.revokeObjectURL(u)
    }
  }, [item.blobId])
  return (
    <div className="media-thumb">
      {url &&
        (item.kind === 'photo' ? (
          <img src={url} alt="" />
        ) : (
          <video src={url} muted playsInline loop autoPlay />
        ))}
      {item.kind === 'video' && <span className="badge-video" aria-hidden="true">▶</span>}
      <button type="button" className="remove" onClick={onRemove} aria-label={label}>
        ×
      </button>
    </div>
  )
}

export default function Editor({ id, sheet }: { id: string; sheet?: 'preview' | 'export' }) {
  const { t } = useI18n()
  const [trip, setTrip] = useState<Trip | null>(null)
  const [missing, setMissing] = useState(false)
  const [toast, setToast] = useState<string>()
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [overIndex, setOverIndex] = useState<number | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const mediaTarget = useRef<number>(-1)

  useEffect(() => {
    getTrip(id).then((tr) => (tr ? setTrip(tr) : setMissing(true)))
  }, [id])

  useEffect(() => {
    if (!toast) return
    const x = setTimeout(() => setToast(undefined), 3500)
    return () => clearTimeout(x)
  }, [toast])

  // Salva sozinho a cada mudança (sem botão de salvar para esquecer).
  const first = useRef(true)
  useEffect(() => {
    if (!trip) return
    if (first.current) {
      first.current = false
      return
    }
    const x = setTimeout(() => saveTrip(trip), 300)
    return () => clearTimeout(x)
  }, [trip])

  useEffect(() => {
    if (missing) go({ name: 'home' }, true)
  }, [missing])

  const update = useCallback((fn: (tr: Trip) => Trip) => setTrip((tr) => (tr ? fn(tr) : tr)), [])
  const roads = useRoadRoutes(trip ?? undefined, update)

  if (!trip) return null

  const setStops = (stops: Stop[], legs = trip.legs) =>
    update((tr) => ({ ...tr, stops, legs: normalizeLegs(stops, legs, legs[legs.length - 1]?.transport ?? 'plane') }))

  const addPlace = (p: Place) => {
    const stop: Stop = { id: newId(), name: p.name, detail: p.detail, coord: p.coord, kind: p.kind }
    const prev = trip.stops[trip.stops.length - 1]
    // Primeiro palpite de transporte pela distância; o usuário troca no seletor.
    const guess: Transport = !prev ? 'plane' : distanceKm(prev.coord, p.coord) > 700 ? 'plane' : 'car'
    setStops([...trip.stops, stop], prev ? [...trip.legs, { transport: guess }] : trip.legs)
    if (p.kind === 'mountain') fillAltitude(stop.id, p.coord)
  }

  // Busca a altitude do pico sem travar a tela; o usuário pode corrigir depois.
  const fillAltitude = (stopId: string, coord: Stop['coord']) => {
    elevationOf(coord)
      .then((alt) => {
        if (alt === undefined) return
        update((tr) => ({ ...tr, stops: tr.stops.map((s) => (s.id === stopId && s.altitude === undefined ? { ...s, altitude: alt } : s)) }))
      })
      .catch(() => {})
  }

  const move = (from: number, to: number) => {
    if (to < 0 || to >= trip.stops.length || from === to) return
    const stops = [...trip.stops]
    const [s] = stops.splice(from, 1)
    stops.splice(to, 0, s)
    setStops(stops)
  }

  const removeStop = (i: number) => {
    const s = trip.stops[i]
    for (const m of galleryOf(s)) deleteBlob(m.blobId)
    const legs = [...trip.legs]
    legs.splice(Math.min(i, legs.length - 1), 1)
    setStops(
      trip.stops.filter((_, j) => j !== i),
      legs,
    )
  }

  const patchStop = (i: number, patch: Partial<Stop>) =>
    update((tr) => ({ ...tr, stops: tr.stops.map((s, j) => (j === i ? { ...s, ...patch } : s)) }))

  const setTransport = (i: number, transport: Transport) =>
    update((tr) => ({ ...tr, legs: tr.legs.map((l, j) => (j === i ? { ...l, transport } : l)) }))

  const setBend = (i: number, bend: number | undefined) =>
    update((tr) => ({
      ...tr,
      legs: tr.legs.map((l, j) => {
        if (j !== i) return l
        const { bend: _old, ...rest } = l
        return bend === undefined ? rest : { ...rest, bend }
      }),
    }))

  const onMediaFiles = async (files: File[]) => {
    const i = mediaTarget.current
    if (i < 0) return
    const stopId = trip.stops[i].id
    // Regra: até 3 fotos OU 1 vídeo por parada.
    let current = galleryOf(trip.stops[i])
    let refused = false
    for (const file of files) {
      const isVideo = file.type.startsWith('video/')
      if (!galleryHasRoom(current) || (isVideo && current.length > 0)) {
        refused = true
        continue
      }
      try {
        const { media, trimmed } = await ingestMedia(file)
        current = fitGallery([...current, media])
        const next = current
        update((tr) => ({
          ...tr,
          stops: tr.stops.map((s) => (s.id === stopId ? { ...s, gallery: next, media: undefined, date: s.date ?? media.takenAt } : s)),
        }))
        if (trimmed) setToast(t('editor.stop.media.tooLong'))
      } catch {
        setToast(t('editor.stop.media.error'))
      }
    }
    if (refused) setToast(t('editor.stop.media.max', { n: MAX_PHOTOS_PER_STOP }))
  }

  const removeMedia = (i: number, blobId: string) => {
    deleteBlob(blobId)
    patchStop(i, { gallery: galleryOf(trip.stops[i]).filter((m) => m.blobId !== blobId), media: undefined })
  }

  const toggleMountain = (i: number) => {
    const s = trip.stops[i]
    const mountain = s.kind !== 'mountain'
    patchStop(i, { kind: mountain ? 'mountain' : 'city' })
    if (mountain && s.altitude === undefined) fillAltitude(s.id, s.coord)
  }

  const canPreview = trip.stops.length >= 2

  return (
    <div className="editor">
      <header className="topbar">
        <a className="btn btn-ghost back-btn" href={href({ name: 'home' })} aria-label={t('editor.back')}>
          <Icon name="back" />
          <span className="back-label">{t('editor.back')}</span>
        </a>
        <input
          className="title-input"
          value={trip.title}
          placeholder={t('editor.title.placeholder')}
          aria-label={t('editor.title.placeholder')}
          onChange={(e) => update((tr) => ({ ...tr, title: e.target.value }))}
        />
      </header>
      <div className="map">
        <EditorMap trip={trip} onBend={setBend} />
        {trip.legs.some((_, i) => curvedLeg(trip, i)) && trip.stops.length > 1 && <p className="hint map-hint">{t('editor.leg.curve.hint')}</p>}
      </div>
      <section className="panel">
        <SearchBox onPick={addPlace} />
        {trip.stops.length === 0 && <p className="hint">{t('editor.stops.empty')}</p>}
        {trip.stops.length > 2 && (
          <div className="stop-tools">
            <button
              className="chip"
              data-tip={t('tip.tools.sortDate')}
              disabled={trip.stops.filter((s) => s.date).length < 2}
              onClick={() =>
                update((tr) => {
                  // Ordena as paradas pela data (as sem data ficam onde estão em relação às vizinhas) e leva o transporte junto.
                  const pairs = tr.stops.map((s, i) => ({ s, leg: i ? tr.legs[i - 1] : undefined, i }))
                  const sorted = [...pairs].sort((a, b) => (a.s.date && b.s.date ? a.s.date.localeCompare(b.s.date) : 0) || a.i - b.i)
                  const stops = sorted.map((p) => p.s)
                  const legs = sorted.slice(1).map((p) => ({ transport: p.leg?.transport ?? 'car' }))
                  return { ...tr, stops, legs: normalizeLegs(stops, legs) }
                })
              }
            >
              <Icon name="calendar" /> {t('editor.tools.sortDate')}
            </button>
            <button
              className="chip"
              data-tip={t('tip.tools.reverse')}
              onClick={() =>
                update((tr) => {
                  const stops = [...tr.stops].reverse()
                  const legs = [...tr.legs].reverse().map((l) => ({ transport: l.transport, straight: l.straight, ...(l.bend !== undefined ? { bend: -l.bend } : {}) }))
                  return { ...tr, stops, legs: normalizeLegs(stops, legs) }
                })
              }
            >
              <Icon name="restart" /> {t('editor.tools.reverse')}
            </button>
          </div>
        )}
        <ol className="stops">
          {trip.stops.map((s, i) => (
            <li key={s.id}>
              <div
                className={`card stop${dragIndex === i ? ' dragging' : ''}${overIndex === i && dragIndex !== i ? ' over' : ''}`}
                draggable
                onDragStart={() => setDragIndex(i)}
                onDragOver={(e) => {
                  e.preventDefault()
                  setOverIndex(i)
                }}
                onDragEnd={() => {
                  setDragIndex(null)
                  setOverIndex(null)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  if (dragIndex !== null) move(dragIndex, i)
                  setDragIndex(null)
                  setOverIndex(null)
                }}
              >
                <div className="head">
                  <span className="num">{i + 1}</span>
                  <div className="name">
                    <strong>{s.name}</strong>
                    {s.detail && <span>{s.detail}</span>}
                  </div>
                  <div className="tools">
                    <button className="btn btn-ghost btn-icon" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={t('editor.stop.up')}>
                      <Icon name="up" />
                    </button>
                    <button
                      className="btn btn-ghost btn-icon"
                      onClick={() => move(i, i + 1)}
                      disabled={i === trip.stops.length - 1}
                      aria-label={t('editor.stop.down')}
                    >
                      <Icon name="down" />
                    </button>
                    <button className="btn btn-ghost btn-icon btn-danger" onClick={() => removeStop(i)} aria-label={t('editor.stop.remove')}>
                      <Icon name="trash" />
                    </button>
                  </div>
                </div>
                <div className="meta">
                  <label className="small">
                    <span className="sr-only">{t('editor.stop.date')}</span>
                    <input type="date" data-tip={t('tip.stop.date')} value={s.date ?? ''} onChange={(e) => patchStop(i, { date: e.target.value || undefined })} />
                  </label>
                  <button
                    type="button"
                    className="chip"
                    aria-pressed={s.kind === 'mountain'}
                    data-tip={t('tip.stop.mountain')}
                    onClick={() => toggleMountain(i)}
                  >
                    <Icon name="mountain" /> {t('editor.stop.mountain')}
                  </button>
                  {s.kind === 'mountain' && (
                    <label className="small alt">
                      <input
                        type="number"
                        inputMode="numeric"
                        min={-500}
                        max={9000}
                        value={s.altitude ?? ''}
                        placeholder="—"
                        aria-label={t('editor.stop.altitude')}
                        data-tip={t('tip.stop.altitude')}
                        onChange={(e) => {
                          const n = e.target.valueAsNumber
                          patchStop(i, { altitude: Number.isFinite(n) ? Math.max(-500, Math.min(9000, Math.round(n))) : undefined })
                        }}
                      />
                      <span className="muted">m</span>
                    </label>
                  )}
                  <label className="small pause">
                    <span className="sr-only">{t('editor.stop.pause')}</span>
                    <select
                      value={s.pause ?? ''}
                      data-tip={t('tip.stop.pause')}
                      onChange={(e) => patchStop(i, { pause: (e.target.value || undefined) as StopPause | undefined })}
                    >
                      <option value="short">{t('editor.stop.pause.short')}</option>
                      <option value="">{t('editor.stop.pause.normal')}</option>
                      <option value="long">{t('editor.stop.pause.long')}</option>
                    </select>
                  </label>
                </div>
                <input
                  className="note-input"
                  type="text"
                  maxLength={MAX_NOTE}
                  value={s.note ?? ''}
                  placeholder={t('editor.stop.note')}
                  aria-label={t('editor.stop.note')}
                  data-tip={t('tip.stop.note')}
                  onChange={(e) => patchStop(i, { note: e.target.value || undefined })}
                />
                <div className="gallery">
                  {galleryOf(s).map((m) => (
                    <MediaThumb key={m.blobId} item={m} label={t('editor.stop.media.remove')} onRemove={() => removeMedia(i, m.blobId)} />
                  ))}
                  {galleryHasRoom(galleryOf(s)) && (
                    <button
                      type="button"
                      className={`media-add${galleryOf(s).length ? '' : ' wide'}`}
                      data-tip={t('tip.stop.media')}
                      onClick={() => {
                        mediaTarget.current = i
                        fileRef.current?.click()
                      }}
                    >
                      <Icon name="image" />
                      <span>{galleryOf(s).length ? t('editor.stop.media.more') : t('editor.stop.media.add')}</span>
                    </button>
                  )}
                </div>
              </div>
              {i < trip.stops.length - 1 && (
                <div className="leg">
                  <TransportIcon t={trip.legs[i]?.transport ?? 'plane'} />
                  <label>
                    <span className="sr-only">{t('editor.leg.transport')}</span>
                    <select data-tip={t('tip.leg.transport')} value={trip.legs[i]?.transport ?? 'plane'} onChange={(e) => setTransport(i, e.target.value as Transport)}>
                      {TRANSPORTS.map((tr) => (
                        <option key={tr} value={tr}>
                          {t(`transport.${tr}`)}
                        </option>
                      ))}
                    </select>
                  </label>
                  {roadProfile(trip.legs[i]?.transport ?? 'plane') && (() => {
                    const leg = trip.legs[i]
                    const prof = roadProfile(leg.transport)!
                    const st = roads[routeKey(s.coord, trip.stops[i + 1].coord, prof)]
                    const on = !leg.straight
                    return (
                      <button
                        type="button"
                        className={'chip road' + (on ? ' on' : '')}
                        aria-pressed={on}
                        data-tip={on && st === 'fail' ? t('editor.leg.road.fail') : t('tip.leg.road')}
                        onClick={() => update((tr) => ({ ...tr, legs: tr.legs.map((l, j) => (j === i ? { ...l, straight: on ? true : undefined } : l)) }))}
                      >
                        <Icon name="route" />
                        <span>{on && st === 'loading' ? t('editor.leg.road.loading') : prof === 'foot' ? t('editor.leg.road.trail') : t('editor.leg.road')}</span>
                        {on && st === 'fail' && <span aria-hidden="true">!</span>}
                      </button>
                    )
                  })()}
                  {curvedLeg(trip, i) && (() => {
                    const curved = trip.legs[i].bend !== 0
                    return (
                      <button
                        type="button"
                        className={'chip road' + (curved ? ' on' : '')}
                        aria-pressed={curved}
                        data-tip={t('editor.leg.curve.hint')}
                        onClick={() => setBend(i, curved ? 0 : undefined)}
                      >
                        <Icon name="route" />
                        <span>{curved ? t('editor.leg.curve') : t('editor.leg.straight')}</span>
                      </button>
                    )
                  })()}
                  <span className="km" data-tip={t('tip.leg.km')}>
                    {Math.round(
                      !trip.legs[i]?.straight && trip.legs[i]?.route?.km && roadProfile(trip.legs[i].transport)
                        ? trip.legs[i].route!.km!
                        : distanceKm(s.coord, trip.stops[i + 1].coord),
                    ).toLocaleString()}{' '}
                    km
                  </span>
                </div>
              )}
            </li>
          ))}
        </ol>
        {trip.stops.length === 1 && <p className="hint">{t('editor.stops.needTwo')}</p>}
        <input
          ref={fileRef}
          type="file"
          accept="image/*,video/*"
          multiple
          hidden
          onChange={(e) => {
            const fs = Array.from(e.target.files ?? [])
            if (fs.length) onMediaFiles(fs)
            e.target.value = ''
          }}
        />
      </section>
      <button className="btn btn-primary fab" data-tip={t('tip.preview')} disabled={!canPreview} onClick={() => go({ name: 'editor', id, sheet: 'preview' })}>
        <Icon name="play" /> {t('editor.preview')}
      </button>
      {toast && <div className="toast">{toast}</div>}
      <Suspense fallback={null}>
        {canPreview && sheet === 'preview' && (
          <PreviewSheet
            trip={trip}
            onChange={(style) => update((tr) => ({ ...tr, style }))}
            onClose={() => go({ name: 'editor', id })}
            onExport={() => go({ name: 'editor', id, sheet: 'export' })}
          />
        )}
        {canPreview && sheet === 'export' && <ExportSheet trip={trip} onClose={() => go({ name: 'editor', id, sheet: 'preview' })} />}
      </Suspense>
    </div>
  )
}
