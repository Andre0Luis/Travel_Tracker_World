import { useI18n } from '../i18n'
import { href } from '../router'
import { Icon } from '../components/Icons'

export default function Import() {
  const { t } = useI18n()
  return (
    <div className="screen">
      <header className="topbar">
        <a className="btn btn-ghost btn-icon" href={href({ name: 'home' })} aria-label={t('editor.back')}>
          <Icon name="back" />
        </a>
        <h2 style={{ fontSize: 18 }}>{t('import.title')}</h2>
      </header>
      <main className="container">
        <p>{t('import.intro')}</p>
      </main>
    </div>
  )
}
