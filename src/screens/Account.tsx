import { useEffect, useState, type FormEvent } from 'react'
import { useI18n, type Key } from '../i18n'
import { href } from '../router'
import { Icon } from '../components/Icons'
import { SiteFooter } from '../components/SiteFooter'
import { authErrorCode, authErrorKey, useAuth } from '../cloud/auth'

type Mode = 'signin' | 'signup' | 'reset'

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

export default function Account() {
  const { t, locale } = useI18n()
  const auth = useAuth()
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ key: Key; ok?: boolean; code?: string }>()

  const run = async (fn: () => Promise<void>, okKey?: Key) => {
    setBusy(true)
    setMsg(undefined)
    try {
      await fn()
      if (okKey) setMsg({ key: okKey, ok: true })
    } catch (e) {
      setMsg({ key: authErrorKey(e) as Key, code: authErrorCode(e) })
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (auth.redirectError) setMsg({ key: authErrorKey(auth.redirectError) as Key, code: authErrorCode(auth.redirectError) })
  }, [auth.redirectError])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const em = email.trim()
    if (mode === 'reset') return run(() => auth.resetPassword(em), 'account.reset.sent')
    if (mode === 'signup') return run(() => auth.signUpEmail(em, password, name.trim()), 'account.signup.done')
    return run(() => auth.signInEmail(em, password))
  }

  const top = (
    <header className="topbar">
      <a className="btn btn-ghost back-btn" href={href({ name: 'home' })} aria-label={t('editor.back')}>
        <Icon name="back" />
        <span className="back-label">{t('editor.back')}</span>
      </a>
      <h2 style={{ fontSize: 18 }}>{t('account.title')}</h2>
    </header>
  )

  if (!auth.enabled)
    return (
      <div className="screen">
        {top}
        <main className="container narrow">
          <p className="muted">{t('account.disabled')}</p>
          <SiteFooter />
        </main>
      </div>
    )

  if (auth.registered && auth.account) {
    const a = auth.account
    const s = auth.sync
    return (
      <div className="screen">
        {top}
        <main className="container narrow account">
          <section className="card account-card">
            {a.photo ? <img className="avatar" src={a.photo} alt="" referrerPolicy="no-referrer" /> : <span className="avatar"><Icon name="user" /></span>}
            <div>
              <strong>{a.name || a.email}</strong>
              {a.name && a.email && <span className="muted small">{a.email}</span>}
            </div>
          </section>
          <section className="card about-block">
            <h3>{t('account.sync.title')}</h3>
            <p className="muted small">{t('about.privacy.account')}</p>
            <p className="small">
              {s.status === 'syncing'
                ? t('account.sync.running')
                : s.status === 'error'
                  ? t('account.sync.error')
                  : s.at
                    ? t('account.sync.done', { time: new Date(s.at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) })
                    : ''}
            </p>
            <button className="btn" disabled={s.status === 'syncing'} onClick={() => auth.syncNow()}>
              <Icon name="restart" /> {t('account.sync.now')}
            </button>
          </section>
          {auth.isAdmin && (
            <a className="btn" href={href({ name: 'admin' })}>
              <Icon name="chart" /> {t('admin.title')}
            </a>
          )}
          <button className="btn btn-ghost btn-danger" onClick={() => run(() => auth.signOut())}>
            <Icon name="logout" /> {t('account.signout')}
          </button>
          <SiteFooter />
        </main>
      </div>
    )
  }

  return (
    <div className="screen">
      {top}
      <main className="container narrow account">
        <section className="about-hero">
          <h1>{t(mode === 'signup' ? 'account.signup.title' : mode === 'reset' ? 'account.reset.title' : 'account.signin.title')}</h1>
          <p className="muted">{t('account.why')}</p>
        </section>
        {mode !== 'reset' && (
          <>
            <button className="btn google" disabled={busy || !auth.ready} onClick={() => run(() => auth.signInGoogle())}>
              <GoogleMark /> {t('account.google')}
            </button>
            <div className="or">
              <span>{t('account.or')}</span>
            </div>
          </>
        )}
        <form className="card account-form" onSubmit={submit}>
          {mode === 'signup' && (
            <label>
              <span className="field-label">{t('account.name')}</span>
              <input type="text" autoComplete="name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
          )}
          <label>
            <span className="field-label">{t('account.email')}</span>
            <input type="email" required autoComplete="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {mode !== 'reset' && (
            <label>
              <span className="field-label">{t('account.password')}</span>
              <input
                type="password"
                required
                minLength={mode === 'signup' ? 8 : 6}
                maxLength={128}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              {mode === 'signup' && <span className="muted small">{t('account.password.hint')}</span>}
            </label>
          )}
          {msg && (
            <p className="small" role="status" style={{ color: msg.ok ? 'var(--ocean)' : 'var(--danger)' }}>
              {t(msg.key)}
              {msg.code && <span className="err-code"> ({msg.code})</span>}
            </p>
          )}
          <button className="btn btn-primary" type="submit" disabled={busy || !auth.ready}>
            {t(mode === 'signup' ? 'account.signup' : mode === 'reset' ? 'account.reset' : 'account.signin')}
          </button>
        </form>
        <div className="account-links small">
          {mode === 'signin' && (
            <>
              <button type="button" className="link" onClick={() => setMode('signup')}>
                {t('account.toSignup')}
              </button>
              <button type="button" className="link" onClick={() => setMode('reset')}>
                {t('account.toReset')}
              </button>
            </>
          )}
          {mode !== 'signin' && (
            <button type="button" className="link" onClick={() => setMode('signin')}>
              {t('account.toSignin')}
            </button>
          )}
        </div>
        <p className="muted small" style={{ textAlign: 'center' }}>
          {t('account.optional')}
        </p>
        <SiteFooter />
      </main>
    </div>
  )
}
