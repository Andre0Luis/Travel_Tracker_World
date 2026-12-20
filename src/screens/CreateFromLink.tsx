import { track } from '../cloud/stats'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useI18n } from '../i18n'
import { go, href } from '../router'
import { Icon, TransportIcon } from '../components/Icons'
import { SiteFooter } from '../components/SiteFooter'
import { parseMagicLink } from '../model/magicLink'
import { emptyTrip, fitGallery, galleryHasRoom, MAX_PHOTOS_PER_STOP, newId, normalizeLegs, type Leg, type Stop, type StopMedia } from '../model/types'
import { searchPlaces } from '../geo/search'
import { distanceKm } from '../geo/geo'
import { deleteBlob, saveTrip } from '../storage/db'
import { ingestMedia } from '../storage/mediaIngest'
import { MediaThumb } from '../components/MediaThumb'
import { SITE_URL } from '../cloud/config'
import { SearchBox } from '../components/SearchBox'
import type { Place } from '../geo/search'
import { localSuggest, wikidataSuggest } from '../geo/suggest'

/** Abre um "link mágico" (de um assistente ou de um amigo) e cria a viagem depois de confirmar. */
export default function CreateFromLink({ query }: { query: string }) {
  const { t, locale } = useI18n()
  const parsed = useMemo(() => parseMagicLink(query), [query])
  const [found, setFound] = useState<(Stop | null)[]>([])
  const [busy, setBusy] = useState(true)
  const [editing, setEditing] = useState<number | null>(null)
  /** Fotos ou vídeo de cada parada, escolhidos antes de criar a viagem. */
  const [media, setMedia] = useState<StopMedia[][]>([])
  const [note, setNote] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const mediaTarget = useRef(-1)

  const pickMedia = (i: number) => {
    mediaTarget.current = i
    fileRef.current?.click()
  }

  const onMediaFiles = async (files: File[]) => {
    const i = mediaTarget.current
    if (i < 0) return
    // Regra: até 3 fotos OU 1 vídeo por parada.
    let current = media[i] ?? []
    let msg = ''
    for (const file of files) {
      const isVideo = file.type.startsWith('video/')
      if (!galleryHasRoom(current) || (isVideo && current.length > 0)) {
        msg = t('editor.stop.media.max', { n: MAX_PHOTOS_PER_STOP })
        continue
      }
      try {
        const { media: m, trimmed } = await ingestMedia(file)
        current = fitGallery([...current, m])
        const next = current
        setMedia((all) => {
          const n = [...all]
          n[i] = next
          return n
        })
        if (trimmed) msg = t('editor.stop.media.tooLong')
      } catch {
        msg = t('editor.stop.media.error')
      }
    }
    setNote(msg)
  }

  const removeMedia = (i: number, blobId: string) => {
    deleteBlob(blobId)
    setMedia((all) => {
      const n = [...all]
      n[i] = (n[i] ?? []).filter((m) => m.blobId !== blobId)
      return n
    })
  }

  /** Troca o lugar de uma parada (quando a busca achou o lugar errado). */
  const replace = (i: number, p: Place) => {
    const s = parsed!.stops[i]
    const mountain = s.mountain || p.kind === 'mountain'
    setFound((f) => {
      const n = [...f]
      n[i] = {
        id: n[i]?.id ?? newId(),
        name: s.name,
        coord: p.coord,
        detail: p.detail ?? p.name,
        date: s.date,
        ...(mountain ? { kind: 'mountain' as const } : {}),
        ...(s.altitude ? { altitude: s.altitude } : {}),
      }
      return n
    })
    setEditing(null)
  }

  useEffect(() => {
    if (parsed) track('link_open')
  }, [parsed])

  useEffect(() => {
    if (!parsed) return
    let alive = true
    ;(async () => {
      const out: (Stop | null)[] = []
      for (const s of parsed.stops) {
        let coord = s.coord
        let detail: string | undefined
        let mountain = s.mountain
        if (!coord) {
          // Procura o nome (uma busca por vez, para não sobrecarregar o serviço).
          let r = await searchPlaces(s.name, locale).catch(() => [] as Place[])
          // Serviço de busca fora do ar: tenta as cidades do próprio app e o Wikidata.
          if (!r.length) r = await localSuggest(s.name, locale).catch(() => [] as Place[])
          if (!r.length) r = await wikidataSuggest(s.name, locale).catch(() => [] as Place[])
          const prev = [...out].reverse().find(Boolean)?.coord
          const best = pickNear(r, prev)
          coord = best?.coord
          detail = best?.detail
          mountain ||= best?.kind === 'mountain'
        }
        out.push(
          coord
            ? {
                id: newId(),
                name: s.name,
                coord,
                detail,
                date: s.date,
                ...(mountain ? { kind: 'mountain' as const } : {}),
                ...(s.altitude ? { altitude: s.altitude } : {}),
              }
            : null,
        )
        if (alive) setFound([...out])
      }
      if (alive) setBusy(false)
    })()
    return () => {
      alive = false
    }
  }, [parsed, locale])

  const create = async () => {
    if (!parsed) return
    const trip = emptyTrip(parsed.title || t('trip.untitled'))
    track('link_create')
    const stops: Stop[] = []
    const legs: Leg[] = []
    parsed.stops.forEach((s, i) => {
      const found_ = found[i]
      if (!found_) return
      const gallery = media[i] ?? []
      const st: Stop = gallery.length ? { ...found_, gallery, date: found_.date ?? gallery[0].takenAt } : found_
      if (stops.length) {
        const prev = stops[stops.length - 1]
        legs.push({ transport: s.transport ?? (distanceKm(prev.coord, st.coord) > 700 ? 'plane' : 'car') })
      }
      stops.push(st)
    })
    trip.stops = stops
    if (parsed.ai) trip.aiBy = parsed.ai
    trip.legs = normalizeLegs(stops, legs)
    await saveTrip(trip)
    go({ name: 'editor', id: trip.id, sheet: 'preview' }, true)
  }

  const ok = found.filter(Boolean).length
  return (
    <div className="screen">
      <header className="topbar">
        <a className="btn btn-ghost back-btn" href={href({ name: 'home' })} aria-label={t('editor.back')}>
          <Icon name="back" />
          <span className="back-label">{t('editor.back')}</span>
        </a>
        <h2 style={{ fontSize: 18 }}>{query.trim() ? t('link.title') : t('ai.title')}</h2>
      </header>
      <main className="container">
        {!parsed && !query.trim() ? (
          <AiHelper />
        ) : !parsed ? (
          <p className="muted">{t('link.invalid')}</p>
        ) : (
          <section className="card link-card">
            <h1 style={{ fontSize: 24 }}>{parsed.title || t('trip.untitled')}</h1>
            <p className="muted small">{t('link.body')}</p>
            <p className="muted small">{t('link.media.hint')}</p>
            {parsed.ai && <p className="small ai-credit">✨ {t('link.aiBy', { ai: parsed.ai })}</p>}
            <ol className="link-stops">
              {parsed.stops.map((s, i) => (
                <li key={i}>
                  <span>
                    {i > 0 && <TransportIcon t={s.transport ?? 'car'} />}
                    <strong>{s.name}</strong>
                    {s.mountain && <span className="meta-pill text"> ▲ {s.altitude ? `${s.altitude} m` : ''}</span>}
                    <br />
                    <span className="small muted">
                      {found[i]
                        ? (found[i]!.detail ?? `${found[i]!.coord[1].toFixed(3)}, ${found[i]!.coord[0].toFixed(3)}`)
                        : i < found.length
                          ? t('link.notFound')
                          : t('link.searching')}
                    </span>
                    {(media[i]?.length ?? 0) > 0 && (
                      <div className="gallery link-media">
                        {media[i].map((m) => (
                          <MediaThumb key={m.blobId} item={m} label={t('editor.stop.media.remove')} onRemove={() => removeMedia(i, m.blobId)} />
                        ))}
                      </div>
                    )}
                    {editing === i && (
                      <div className="link-edit">
                        <SearchBox onPick={(p) => replace(i, p)} placeholder={t('link.edit.placeholder', { name: s.name })} mountainsFirst={!!s.mountain} />
                      </div>
                    )}
                  </span>
                  <div className="link-actions">
                    {found[i] && galleryHasRoom(media[i] ?? []) && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-small link-edit-btn"
                        onClick={() => pickMedia(i)}
                        aria-label={t('link.media.add', { name: s.name })}
                        data-tip={t('link.media.tip')}
                      >
                        <Icon name="image" />
                      </button>
                    )}
                    {i < found.length && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-small link-edit-btn"
                        onClick={() => setEditing(editing === i ? null : i)}
                        aria-expanded={editing === i}
                        data-tip={t('link.edit.tip')}
                      >
                        {editing === i ? t('link.edit.cancel') : t('link.edit')}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ol>
            {note && <p className="hint">{note}</p>}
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
            <button className="btn btn-primary" disabled={busy || ok < 1} onClick={create}>
              <Icon name="play" /> {busy ? t('link.searching') : t('link.create', { n: ok })}
            </button>
          </section>
        )}
        <SiteFooter />
      </main>
    </div>
  )
}

/** Entre os resultados, prefere um perto da parada anterior quando o primeiro está do outro lado do mundo. */
export function pickNear(r: Place[], prev?: [number, number]): Place | undefined {
  if (!r.length || !prev) return r[0]
  if (distanceKm(prev, r[0].coord) < 3000) return r[0]
  const near = r.slice(1, 8).find((p) => distanceKm(prev, p.coord) < 3000)
  return near ?? r[0]
}

/**
 * Monta o pedido para um assistente de IA (ChatGPT, Grok, Muse, Gemini...) devolver o link mágico.
 * O texto já leva embutidas as regras do link, porque muitos assistentes não conseguem abrir o llms.txt.
 */
export function aiPrompt(description: string, origin: string, lang: string): string {
  const site = origin.replace(/\/$/, '')
  const rules = [
    `${site}/#/criar?titulo=TITLE&p=STOP&p=STOP...`,
    '- p = one stop, in travel order (max 60). Inside each stop, in this order: Name, then @lat,lng (decimal, recommended), ^ for mountain or ^1877 with altitude in meters, ~transport used to ARRIVE at this stop (plane, car, van, bus, train, boat, bike, walk), #YYYY-MM-DD date.',
    '- URL-encode spaces and accents (^ = %5E, # = %23).',
    '- Add &ia=YOUR_NAME at the end (e.g. &ia=ChatGPT, &ia=Muse, &ia=Grok) so the video credits you.',
    `- Format example only (do NOT copy these stops, use only the trip described above): ${site}/#/criar?titulo=Example&p=City%20A@-10.0,-50.0&p=Mountain%20B@-11.0,-51.0%5E2000~car%232026-01-31&p=City%20C@-12.0,-52.0~plane`,
  ].join('\n')
  const ask =
    lang === 'en'
      ? 'Build the Travel Tracker World magic link for the trip below. Use real coordinates, mark mountains with their altitude and pick the most likely transport for each leg. Reply with the link and a one-line summary of the stops.'
      : lang === 'es'
        ? 'Arma el enlace mágico de Travel Tracker World para el viaje de abajo. Usa coordenadas reales, marca las montañas con su altitud y elige el transporte más probable para cada tramo. Responde con el enlace y un resumen de una línea de las paradas.'
        : 'Monte o link mágico do Travel Tracker World para a viagem abaixo. Use coordenadas reais, marque as montanhas com a altitude e escolha o transporte mais provável de cada trecho. Responda com o link e um resumo de uma linha das paradas.'
  const label = lang === 'en' ? 'Trip' : lang === 'es' ? 'Viaje' : 'Viagem'
  const guide =
    lang === 'en'
      ? `First read and follow the guide at ${site}/llms.txt. Use only the places I describe below.`
      : lang === 'es'
        ? `Primero lee y sigue la guía en ${site}/llms.txt. Usa solo los lugares que describo abajo.`
        : `Primeiro leia e siga o guia em ${site}/llms.txt. Use só os lugares que eu descrevo abaixo.`
  return `${guide}\n\n${ask}\n\n${label}: ${description.trim()}\n\n[Travel Tracker World link format, in case you cannot open the guide]\n${rules}`
}

const AI_APPS = [
  { name: 'ChatGPT', url: (q: string) => `https://chatgpt.com/?q=${encodeURIComponent(q)}` },
  { name: 'Grok', url: (q: string) => `https://grok.com/?q=${encodeURIComponent(q)}` },
  { name: 'Muse', url: () => 'https://muse.ai/' },
  { name: 'Gemini', url: () => 'https://gemini.google.com/app' },
]

function AiHelper() {
  const { t, lang } = useI18n()
  const [text, setText] = useState('')
  const [copied, setCopied] = useState(false)
  const ready = text.trim().length >= 3
  useEffect(() => track('ai_open'), [])
  const prompt = aiPrompt(text, SITE_URL, lang)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt)
      track('ai_copy')
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section className="card ai-card">
      <h1 style={{ fontSize: 24 }}>{t('ai.heading')}</h1>
      <p className="muted">{t('ai.intro')}</p>
      <p className="ai-experimental">
        <span className="badge-exp">Beta</span>
        {t('ai.experimental')}
      </p>
      <ol className="ai-steps">
        <li>{t('ai.step1')}</li>
        <li>{t('ai.step2')}</li>
        <li>{t('ai.step3')}</li>
      </ol>
      <label className="field">
        <span className="small muted">{t('ai.label')}</span>
        <textarea rows={4} maxLength={1500} value={text} placeholder={t('ai.placeholder')} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="ai-actions">
        <button className="btn btn-primary" onClick={copy} disabled={!ready} data-tip={t('ai.copy.tip')}>
          <Icon name="copy" />
          {copied ? t('ai.copied') : t('ai.copy')}
        </button>
        {AI_APPS.map((a) => (
          <a
            key={a.name}
            className={ready ? 'btn' : 'btn is-disabled'}
            href={ready ? a.url(prompt) : undefined}
            aria-disabled={!ready}
            onClick={() => track(`ai_${a.name}`)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Icon name="external" />
            {a.name}
          </a>
        ))}
      </div>
      {!ready && <p className="small ai-hint">{t('ai.writeFirst')}</p>}
      <p className="small muted">{t('ai.note')}</p>
    </section>
  )
}
