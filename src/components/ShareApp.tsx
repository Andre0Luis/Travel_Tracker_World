import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n'
import { Icon } from './Icons'
import { SITE_URL } from '../cloud/config'

/** Links de compartilhar de cada rede (só abrem a página da própria rede, nada é enviado sozinho). */
export function shareTargets(text: string, url: string) {
  const u = encodeURIComponent(url)
  const tu = encodeURIComponent(`${text} ${url}`)
  return [
    { id: 'whatsapp', label: 'WhatsApp', href: `https://wa.me/?text=${tu}` },
    { id: 'facebook', label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { id: 'x', label: 'X', href: `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${u}` },
    { id: 'telegram', label: 'Telegram', href: `https://t.me/share/url?url=${u}&text=${encodeURIComponent(text)}` },
  ]
}

/** Botão "Compartilhar o app" com as redes, copiar link e o menu do celular. */
export function ShareApp({ compact }: { compact?: boolean }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const text = t('share.text')

  useEffect(() => {
    if (!open) return
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  const native = async () => {
    try {
      await navigator.share({ title: 'Travel Tracker World', text, url: SITE_URL })
      setOpen(false)
    } catch {
      /* a pessoa fechou o menu */
    }
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(SITE_URL)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt(t('share.copy'), SITE_URL)
    }
  }

  return (
    <div className="share-app" ref={ref}>
      <button
        type="button"
        className={compact ? 'btn btn-small btn-ghost' : 'btn btn-primary share-cta'}
        aria-label={t('share.title')}
        aria-expanded={open}
        data-tip={compact ? t('share.title') : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="share" />
        {!compact && <span>{t('share.title')}</span>}
      </button>
      {open && (
        <div className="share-pop card" role="dialog" aria-label={t('share.title')}>
          <p className="small muted">{t('share.body')}</p>
          {typeof navigator.share === 'function' && (
            <button type="button" className="btn btn-primary" onClick={native}>
              <Icon name="share" /> {t('share.native')}
            </button>
          )}
          <div className="share-grid">
            {shareTargets(text, SITE_URL).map((s) => (
              <a key={s.id} className={`btn btn-small share-${s.id}`} href={s.href} target="_blank" rel="noopener noreferrer">
                {s.label}
              </a>
            ))}
          </div>
          <button type="button" className="btn btn-small" onClick={copy}>
            <Icon name="copy" /> {copied ? t('share.copied') : t('share.copy')}
          </button>
          <p className="small muted">{t('share.instagram')}</p>
        </div>
      )}
    </div>
  )
}
