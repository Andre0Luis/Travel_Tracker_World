import { useEffect, useState } from 'react'
import { useI18n } from '../i18n'
import { href } from '../router'
import { Icon } from '../components/Icons'
import { SiteFooter } from '../components/SiteFooter'
import { PIX_KEY, pixPayload } from '../model/pix'

/** Apoie o projeto: doação por Pix (chave e QR code feitos no próprio aparelho). */
export default function Donate() {
  const { t } = useI18n()
  const payload = pixPayload()
  const [qr, setQr] = useState<string>()
  const [copied, setCopied] = useState<'key' | 'code' | undefined>()

  useEffect(() => {
    import('qrcode')
      .then((m) => m.toDataURL(payload, { margin: 1, width: 560, color: { dark: '#14213D', light: '#FFFFFF' } }))
      .then(setQr)
      .catch(() => setQr(undefined))
  }, [payload])

  const copy = async (text: string, which: 'key' | 'code') => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(which)
      setTimeout(() => setCopied(undefined), 2500)
    } catch {
      setCopied(undefined)
    }
  }

  return (
    <div className="screen">
      <header className="topbar">
        <a className="btn btn-ghost back-btn" href={href({ name: 'home' })} aria-label={t('editor.back')}>
          <Icon name="back" />
          <span className="back-label">{t('editor.back')}</span>
        </a>
        <h2 style={{ fontSize: 18 }}>{t('donate.title')}</h2>
      </header>
      <main className="container">
        <section className="card donate-card">
          <span className="donate-heart" aria-hidden="true">
            <Icon name="heart" />
          </span>
          <h1>{t('donate.heading')}</h1>
          <p className="muted">{t('donate.intro')}</p>
          {qr && <img className="pix-qr" src={qr} alt={t('donate.qr')} width={280} height={280} />}
          <p className="small muted">{t('donate.how')}</p>
          <div className="pix-key">
            <span className="small muted">{t('donate.key')}</span>
            <code>{PIX_KEY}</code>
          </div>
          <div className="ai-actions">
            <button className="btn btn-primary" onClick={() => copy(payload, 'code')}>
              <Icon name="copy" />
              {copied === 'code' ? t('ai.copied') : t('donate.copyCode')}
            </button>
            <button className="btn" onClick={() => copy(PIX_KEY, 'key')}>
              <Icon name="copy" />
              {copied === 'key' ? t('ai.copied') : t('donate.copyKey')}
            </button>
          </div>
          <p className="small muted">{t('donate.thanks')}</p>
        </section>
        <SiteFooter />
      </main>
    </div>
  )
}
