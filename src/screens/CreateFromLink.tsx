import { useEffect, useMemo, useState } from 'react'
import { useI18n } from '../i18n'
import { go, href } from '../router'
import { Icon, TransportIcon } from '../components/Icons'
import { SiteFooter } from '../components/SiteFooter'
import { parseMagicLink } from '../model/magicLink'
import { emptyTrip, newId, normalizeLegs, type Leg, type Stop } from '../model/types'
import { searchPlaces } from '../geo/search'
import { distanceKm } from '../geo/geo'
import { saveTrip } from '../storage/db'

/** Abre um "link mágico" (de um assistente ou de um amigo) e cria a viagem depois de confirmar. */
export default function CreateFromLink({ query }: { query: string }) {
  const { t, locale } = useI18n()
  const parsed = useMemo(() => parseMagicLink(query), [query])
  const [found, setFound] = useState<(Stop | null)[]>([])
  const [busy, setBusy] = useState(true)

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
          const r = await searchPlaces(s.name, locale).catch(() => [])
          coord = r[0]?.coord
          detail = r[0]?.detail
          mountain ||= r[0]?.kind === 'mountain'
        }
        out.push(
          coord
            ? { id: newId(), name: s.name, coord, detail, date: s.date, ...(mountain ? { kind: 'mountain' as const } : {}), ...(s.altitude ? { altitude: s.altitude } : {}) }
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
    const stops: Stop[] = []
    const legs: Leg[] = []
    parsed.stops.forEach((s, i) => {
      const st = found[i]
      if (!st) return
      if (stops.length) {
        const prev = stops[stops.length - 1]
        legs.push({ transport: s.transport ?? (distanceKm(prev.coord, st.coord) > 700 ? 'plane' : 'car') })
      }
      stops.push(st)
    })
    trip.stops = stops
    trip.legs = normalizeLegs(stops, legs)
    await saveTrip(trip)
    go({ name: 'editor', id: trip.id, sheet: 'preview' }, true)
  }

  const ok = found.filter(Boolean).length
  return (
    <div className="screen">
      <header className="topbar">
        <a className="btn btn-ghost btn-icon" href={href({ name: 'home' })} aria-label={t('editor.back')}>
          <Icon name="back" />
        </a>
        <h2 style={{ fontSize: 18 }}>{t('link.title')}</h2>
      </header>
      <main className="container">
        {!parsed ? (
          <p className="muted">{t('link.invalid')}</p>
        ) : (
          <section className="card link-card">
            <h1 style={{ fontSize: 24 }}>{parsed.title || t('trip.untitled')}</h1>
            <p className="muted small">{t('link.body')}</p>
            <ol className="link-stops">
              {parsed.stops.map((s, i) => (
                <li key={i}>
                  {i > 0 && <TransportIcon t={s.transport ?? 'car'} />}
                  <span>
                    <strong>{s.name}</strong>
                    {s.mountain && <span className="meta-pill text"> ▲ {s.altitude ? `${s.altitude} m` : ''}</span>}
                    <br />
                    <span className="small muted">
                      {found[i] ? found[i]!.detail ?? `${found[i]!.coord[1].toFixed(3)}, ${found[i]!.coord[0].toFixed(3)}` : i < found.length ? t('link.notFound') : t('link.searching')}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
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
