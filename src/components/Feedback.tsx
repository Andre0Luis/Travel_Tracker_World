import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../i18n'
import { Icon } from './Icons'
import { cloudEnabled } from '../cloud/config'
import { track } from '../cloud/stats'

type Kind = 'bug' | 'idea' | 'other'

/** Envia o recado para o admin (coleção feedback, só o admin lê). */
async function sendFeedback(kind: Kind, text: string, contact: string, lang: string) {
  const { firebase } = await import('../cloud/firebase')
  const { auth, db, F } = await firebase()
  await auth.authStateReady()
  if (!auth.currentUser) throw new Error('offline')
  await F.addDoc(F.collection(db, 'feedback'), {
    kind,
    text: text.slice(0, 1500),
    ...(contact.trim() ? { contact: contact.trim().slice(0, 200) } : {}),
    page: location.hash.split('?')[0].slice(0, 100) || '#/',
    lang: lang.slice(0, 8),
    ua: navigator.userAgent.slice(0, 200),
    createdAt: F.serverTimestamp(),
  })
}

/** Botão "Enviar sugestão ou reportar problema", com a janela do formulário. */
export function FeedbackButton() {
  const { t, lang } = useI18n()
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<Kind>('bug')
  const [text, setText] = useState('')
  const [contact, setContact] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  if (!cloudEnabled) return null

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (text.trim().length < 3 || state === 'sending') return
    setState('sending')
    try {
      await sendFeedback(kind, text.trim(), contact, lang)
      track('feedback', `feedback_${kind}`)
      setState('sent')
      setText('')
    } catch {
      setState('error')
    }
  }

  return (
    <>
      <button type="button" className="btn btn-small feedback-btn" onClick={() => (setOpen(true), setState('idle'))}>
        <Icon name="message" /> {t('feedback.button')}
      </button>
      {open &&
        createPortal(
          <div className="share-backdrop" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
            <form className="share-pop card feedback-pop" role="dialog" aria-modal="true" aria-label={t('feedback.title')} onSubmit={submit}>
              <div className="share-head">
                <strong>{t('feedback.title')}</strong>
                <button type="button" className="btn btn-ghost btn-small" aria-label={t('share.close')} onClick={() => setOpen(false)}>
                  <Icon name="close" />
                </button>
              </div>
              {state === 'sent' ? (
                <>
                  <p>{t('feedback.thanks')}</p>
                  <button type="button" className="btn btn-primary" onClick={() => setOpen(false)}>
                    {t('share.close')}
                  </button>
                </>
              ) : (
                <>
                  <div className="chip-row" role="radiogroup" aria-label={t('feedback.kind')}>
                    {(['bug', 'idea', 'other'] as Kind[]).map((k) => (
                      <button
                        key={k}
                        type="button"
                        role="radio"
                        aria-checked={kind === k}
                        aria-pressed={kind === k}
                        className="chip"
                        onClick={() => setKind(k)}
                      >
                        {t(k === 'bug' ? 'feedback.kind.bug' : k === 'idea' ? 'feedback.kind.idea' : 'feedback.kind.other')}
                      </button>
                    ))}
                  </div>
                  <label className="field">
                    <span className="small muted">{t('feedback.text')}</span>
                    <textarea
                      rows={4}
                      maxLength={1500}
                      required
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder={t('feedback.placeholder')}
                    />
                  </label>
                  <label className="field">
                    <span className="small muted">{t('feedback.contact')}</span>
                    <input type="text" maxLength={200} value={contact} onChange={(e) => setContact(e.target.value)} placeholder={t('feedback.contact.ph')} />
                  </label>
                  {state === 'error' && <p className="small ai-hint">{t('feedback.error')}</p>}
                  <button type="submit" className="btn btn-primary" disabled={text.trim().length < 3 || state === 'sending'}>
                    {state === 'sending' ? t('feedback.sending') : t('feedback.send')}
                  </button>
                </>
              )}
            </form>
          </div>,
          document.body,
        )}
    </>
  )
}
