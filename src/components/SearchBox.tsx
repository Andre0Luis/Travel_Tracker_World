import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n'
import { Icon } from './Icons'
import { searchPlaces, type Place } from '../geo/search'
import { localSuggest, mergePlaces, wikidataSuggest } from '../geo/suggest'

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}

/** Busca de cidades e montanhas com resultados a cada letra. */
export function SearchBox({ onPick, placeholder, mountainsFirst }: { onPick: (p: Place) => void; placeholder?: string; mountainsFirst?: boolean }) {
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
        const merged = mergePlaces(local, results)
        setState({ q: dq, results: (mountainsFirst ? [...merged.filter((p) => p.kind === 'mountain'), ...merged.filter((p) => p.kind !== 'mountain')] : merged).slice(0, 10) })
      })
      .catch((e) => {
        if ((e as Error).name === 'AbortError') return
        const local = localRef.current.q === dq ? localRef.current.list : []
        setState({ q: dq, ...(local.length ? { results: local } : { submit: true }) })
      })
    return () => ctrl.abort()
  }, [dq, locale, mountainsFirst])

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
          placeholder={placeholder ?? t('editor.search.placeholder')}
          aria-label={placeholder ?? t('editor.search.placeholder')}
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

