import { useEffect, useRef } from 'react'
import { useI18n } from '../i18n'

/**
 * Anúncio pequeno do Google AdSense no rodapé. Só aparece quando o build tem
 * VITE_ADSENSE_CLIENT (ca-pub-...) e VITE_ADSENSE_SLOT; sem eles, nada carrega.
 */
const CLIENT = String(import.meta.env.VITE_ADSENSE_CLIENT ?? '')
const SLOT = String(import.meta.env.VITE_ADSENSE_SLOT ?? '')
export const adsEnabled = /^ca-pub-\d{10,20}$/.test(CLIENT) && /^\d{5,20}$/.test(SLOT)

let loaded = false
function loadScript() {
  if (loaded) return
  loaded = true
  const s = document.createElement('script')
  s.async = true
  s.crossOrigin = 'anonymous'
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT}`
  document.head.appendChild(s)
}

export function AdSlot() {
  const { t } = useI18n()
  const ref = useRef<HTMLModElement>(null)
  useEffect(() => {
    if (!adsEnabled || !ref.current || ref.current.dataset.done) return
    loadScript()
    ref.current.dataset.done = '1'
    try {
      ;((window as unknown as { adsbygoogle?: unknown[] }).adsbygoogle ??= []).push({})
    } catch {
      /* bloqueador de anúncio: tudo bem */
    }
  }, [])
  if (!adsEnabled) return null
  return (
    <aside className="ad-slot" aria-label={t('ads.label')}>
      <span className="ad-label">{t('ads.label')}</span>
      <ins
        ref={ref}
        className="adsbygoogle"
        style={{ display: 'block', width: '100%', height: 90 }}
        data-ad-client={CLIENT}
        data-ad-slot={SLOT}
        data-ad-format="horizontal"
        data-full-width-responsive="false"
      />
    </aside>
  )
}
