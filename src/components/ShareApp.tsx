import { track } from '../cloud/stats'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../i18n'
import { Icon } from './Icons'
import { SITE_URL } from '../cloud/config'

/** Links de compartilhar de cada rede (só abrem a página da própria rede, nada é enviado sozinho). */
export function shareTargets(text: string, base: string) {
  const at = (src: string) => `${base}?src=${src}`
  const u = (src: string) => encodeURIComponent(at(src))
  const tu = (src: string) => encodeURIComponent(`${text} ${at(src)}`)
  return [
    { id: 'whatsapp', label: 'WhatsApp', href: `https://wa.me/?text=${tu('whatsapp')}` },
    { id: 'facebook', label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${u('facebook')}` },
    { id: 'x', label: 'X', href: `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${u('x')}` },
    { id: 'telegram', label: 'Telegram', href: `https://t.me/share/url?url=${u('telegram')}&text=${encodeURIComponent(text)}` },
  ]
}

/** Botão "Compartilhar o app" com as redes, copiar link e o menu do celular. */
export function ShareApp({ compact }: { compact?: boolean }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const text = t('share.text')

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open])

  const native = async () => {
    try {
      await navigator.share({ title: 'Travel Tracker World', text, url: `${SITE_URL}?src=share` })
      track('share_native')
      setOpen(false)
    } catch {
      /* a pessoa fechou o menu */
    }
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${SITE_URL}?src=link`)
      track('share_copy')
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt(t('share.copy'), `${SITE_URL}?src=link`)
    }
  }

  return (
    <div className="share-app">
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
      {open &&
        createPortal(
          <div className="share-backdrop" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
            <div className="share-pop card" role="dialog" aria-modal="true" aria-label={t('share.title')}>
              <div className="share-head">
                <strong>{t('share.title')}</strong>
                <button type="button" className="btn btn-ghost btn-small" aria-label={t('share.close')} onClick={() => setOpen(false)}>
                  <Icon name="close" />
                </button>
              </div>
              <p className="small muted">{t('share.body')}</p>
              {typeof navigator.share === 'function' && (
                <button type="button" className="btn btn-primary" onClick={native}>
                  <Icon name="share" /> {t('share.native')}
                </button>
              )}
              <div className="share-grid">
                {shareTargets(text, SITE_URL).map((s) => (
                  <a key={s.id} className={`btn btn-small share-${s.id}`} href={s.href} target="_blank" rel="noopener noreferrer" onClick={() => track(`share_${s.id}`)}>
                    {s.label}
                  </a>
                ))}
              </div>
              <button type="button" className="btn btn-small" onClick={copy}>
                <Icon name="copy" /> {copied ? t('share.copied') : t('share.copy')}
              </button>
              <p className="small muted">{t('share.instagram')}</p>
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
