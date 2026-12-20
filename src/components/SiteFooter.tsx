import { useI18n } from '../i18n'
import { href } from '../router'
import { AdSlot } from './AdSlot'
import { ShareApp } from './ShareApp'
import { FeedbackButton } from './Feedback'

export const AUTHOR_SITE = 'https://andreluisteixeira.dev'

/** Assinatura de todas as páginas. */
export function SiteFooter() {
  const { t } = useI18n()
  return (
    <footer className="site-footer">
      <AdSlot />
      <div className="footer-actions">
        <ShareApp />
        <FeedbackButton />
      </div>
      <p className="tagline">Every Second Counts</p>
      <p className="small muted">
        © {new Date().getFullYear()} André Luis Teixeira · Platform Engineer
      </p>
      <nav className="small">
        <a href={href({ name: 'help' })}>{t('footer.help')}</a>
        <span aria-hidden="true">·</span>
        <a href={href({ name: 'donate' })}>{t('footer.donate')}</a>
        <span aria-hidden="true">·</span>
        <a href={href({ name: 'about' })}>{t('footer.about')}</a>
        <span aria-hidden="true">·</span>
        <a href="llms.txt">{t('footer.assistants')}</a>
        <span aria-hidden="true">·</span>
        <a href={AUTHOR_SITE} target="_blank" rel="noopener noreferrer">
          andreluisteixeira.dev
        </a>
      </nav>
    </footer>
  )
}
