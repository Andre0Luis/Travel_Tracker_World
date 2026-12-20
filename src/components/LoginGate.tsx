import type { ReactNode } from 'react'
import { useI18n } from '../i18n'
import { useAuth } from '../cloud/auth'
import { href } from '../router'
import { Icon } from './Icons'

/** Mostra o conteúdo só para quem entrou com Google ou e-mail; os outros veem um convite para entrar. */
export function LoginGate({ children, title, text }: { children: ReactNode; title: string; text: string }) {
  const { t } = useI18n()
  const auth = useAuth()
  if (auth.enabled && !auth.ready) return <p className="muted">{t('editor.search.loading')}</p>
  if (auth.registered) return <>{children}</>
  return (
    <section className="signin-cta gate">
      <span className="cta-icon">
        <Icon name="user" />
      </span>
      <div className="cta-text">
        <strong>{title}</strong>
        <span>{auth.enabled ? text : t('account.disabled')}</span>
      </div>
      {auth.enabled && (
        <a className="btn btn-primary" href={href({ name: 'account' })}>
          {t('account.cta.button')}
        </a>
      )}
    </section>
  )
}
