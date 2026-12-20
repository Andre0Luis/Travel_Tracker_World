import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import pt, { type Dict, type Key } from './pt'
import en from './en'
import es from './es'

export type Lang = 'pt' | 'en' | 'es'
export const LANGS: { id: Lang; label: string; locale: string; flag: string }[] = [
  { id: 'pt', label: 'Português', locale: 'pt-BR', flag: '🇧🇷' },
  { id: 'en', label: 'English', locale: 'en', flag: '🇺🇸' },
  { id: 'es', label: 'Español', locale: 'es', flag: '🇪🇸' },
]

const DICTS: Record<Lang, Dict> = { pt, en, es }
const STORAGE_KEY = 'ttw.lang'

export function detectLang(): Lang {
  const saved = localStorage.getItem(STORAGE_KEY) as Lang | null
  if (saved && saved in DICTS) return saved
  for (const l of navigator.languages ?? [navigator.language]) {
    const base = l.slice(0, 2).toLowerCase()
    if (base in DICTS) return base as Lang
  }
  return 'en'
}

export type { Key }
export type TFn = (key: Key, vars?: Record<string, string | number>) => string

export function translate(lang: Lang, key: Key, vars?: Record<string, string | number>): string {
  // Singular: usa a chave "<chave>.one" quando existe e n é 1.
  const one = vars?.n === 1 ? ((key + '.one') as Key) : undefined
  let s = (one && (DICTS[lang][one] ?? pt[one])) || DICTS[lang][key] || pt[key] || key
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v))
  return s
}

interface I18nValue {
  lang: Lang
  locale: string
  setLang: (l: Lang) => void
  t: TFn
}

const I18nContext = createContext<I18nValue | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(detectLang)
  const setLang = useCallback((l: Lang) => {
    localStorage.setItem(STORAGE_KEY, l)
    setLangState(l)
  }, [])
  const locale = LANGS.find((l) => l.id === lang)!.locale
  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])
  const t = useCallback<TFn>((key, vars) => translate(lang, key, vars), [lang])
  const value = useMemo(() => ({ lang, locale, setLang, t }), [lang, locale, setLang, t])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  const v = useContext(I18nContext)
  if (!v) throw new Error('useI18n outside I18nProvider')
  return v
}
