import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n'
import { newId, normalizeLegs, TRANSPORTS, type Stop, type Transport, type Trip } from '../model/types'
import { deleteBlob, getBlob, getTrip, saveTrip } from '../storage/db'
import { go, href } from '../router'
import { distanceKm } from '../geo/geo'
import { searchPlaces, type Place } from '../geo/search'
import { EditorMap } from '../components/EditorMap'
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
  const dq = useDebounced(q.trim(), 350)
  const [state, setState] = useState<{ q: string; results?: Place[]; error?: boolean }>({ q: '' })
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (dq.length < 2) return
    const ctrl = new AbortController()
    searchPlaces(dq, locale, ctrl.signal)
      .then((results) => setState({ q: dq, results }))
      .catch((e) => {
        if ((e as Error).name !== 'AbortError') setState({ q: dq, error: true })
      })
    return () => ctrl.abort()
  }, [dq, locale])

  // Só mostra resultados do texto que está na caixa (nunca os de uma busca anterior).
  const current = state.q === dq && dq === q.trim() && dq.length >= 2 ? state : undefined
  const pick = (p: Place) => {
    onPick(p)
    setQ('')
    setOpen(false)
  }

  return (
    <div className="search">
      <input
        type="search"
        value={q}
        placeholder={t('editor.search.placeholder')}
        aria-label={t('editor.search.placeholder')}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && current?.results?.[0]) pick(current.results[0])
          if (e.key === 'Escape') setOpen(false)
        }}
      />
      {open && current && (
        <ul className="results card" role="listbox">
          {current.error && <li className="msg">{t('editor.search.error')}</li>}
          {current.results?.length === 0 && <li className="msg">{t('editor.search.none')}</li>}
          {current.results?.map((p, i) => (
            <li key={i}>
              <button type="button" onClick={() => pick(p)}>
                {p.name}
                {p.detail && <span className="detail">{p.detail}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function MediaThumb({ stop }: { stop: Stop }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!stop.media) return
    let u: string | undefined
    getBlob(stop.media.blobId).then((b) => {
      if (b) setUrl((u = URL.createObjectURL(b)))
    })
    return () => {
      if (u) URL.revokeObjectURL(u)
    }
  }, [stop.media])
  if (!stop.media || !url) return null
  return stop.media.kind === 'photo' ? (
    <img className="media-thumb" src={url} alt="" />
  ) : (
    <video className="media-thumb" src={url} muted playsInline loop autoPlay />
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

  if (!trip) return null

  const update = (fn: (tr: Trip) => Trip) => setTrip((tr) => (tr ? fn(tr) : tr))
  const setStops = (stops: Stop[], legs = trip.legs) =>
    update((tr) => ({ ...tr, stops, legs: normalizeLegs(stops, legs, legs[legs.length - 1]?.transport ?? 'plane') }))

  const addPlace = (p: Place) => {
    const stop: Stop = { id: newId(), name: p.name, detail: p.detail, coord: p.coord }
    setStops([...trip.stops, stop])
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
    if (s.media) deleteBlob(s.media.blobId)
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

  const onMediaFile = async (file: File) => {
    const i = mediaTarget.current
    if (i < 0) return
    try {
      const old = trip.stops[i].media
      const { media, trimmed } = await ingestMedia(file)
      if (old) deleteBlob(old.blobId)
      patchStop(i, { media, date: trip.stops[i].date ?? media.takenAt })
      if (trimmed) setToast(t('editor.stop.media.tooLong'))
    } catch {
      setToast(t('editor.stop.media.error'))
    }
  }

  const canPreview = trip.stops.length >= 2

  return (
    <div className="editor">
      <header className="topbar">
        <a className="btn btn-ghost btn-icon" href={href({ name: 'home' })} aria-label={t('editor.back')}>
          <Icon name="back" />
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
        <EditorMap trip={trip} />
      </div>
      <section className="panel">
        <SearchBox onPick={addPlace} />
        {trip.stops.length === 0 && <p className="hint">{t('editor.stops.empty')}</p>}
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
                    <input type="date" value={s.date ?? ''} onChange={(e) => patchStop(i, { date: e.target.value || undefined })} />
                  </label>
                  <MediaThumb stop={s} />
                  <button
                    className="btn btn-small"
                    onClick={() => {
                      mediaTarget.current = i
                      fileRef.current?.click()
                    }}
                  >
                    <Icon name="image" /> {t('editor.stop.media.add')}
                  </button>
                  {s.media && (
                    <>
                      <label className="small">
                        <span className="muted">{t('editor.stop.media.date')} </span>
                        <input
                          type="date"
                          value={s.media.takenAt ?? ''}
                          onChange={(e) => patchStop(i, { media: { ...s.media!, takenAt: e.target.value || undefined } })}
                        />
                      </label>
                      <button
                        className="btn btn-small btn-ghost btn-danger"
                        onClick={() => {
                          deleteBlob(s.media!.blobId)
                          patchStop(i, { media: undefined })
                        }}
                      >
                        {t('editor.stop.media.remove')}
                      </button>
                    </>
                  )}
                </div>
              </div>
              {i < trip.stops.length - 1 && (
                <div className="leg">
                  <TransportIcon t={trip.legs[i]?.transport ?? 'plane'} />
                  <label>
                    <span className="sr-only">{t('editor.leg.transport')}</span>
                    <select value={trip.legs[i]?.transport ?? 'plane'} onChange={(e) => setTransport(i, e.target.value as Transport)}>
                      {TRANSPORTS.map((tr) => (
                        <option key={tr} value={tr}>
                          {t(`transport.${tr}`)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <span className="km">{Math.round(distanceKm(s.coord, trip.stops[i + 1].coord)).toLocaleString()} km</span>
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
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) onMediaFile(f)
            e.target.value = ''
          }}
        />
      </section>
      <button className="btn btn-primary fab" disabled={!canPreview} onClick={() => go({ name: 'editor', id, sheet: 'preview' })}>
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
