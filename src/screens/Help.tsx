import { useI18n } from '../i18n'
import { href } from '../router'
import { Icon } from '../components/Icons'
import { SiteFooter } from '../components/SiteFooter'
import { HELP } from './helpContent'

/** Ajuda e como usar: passo a passo de cada parte do app, nos três idiomas. */
export default function Help() {
  const { t, lang } = useI18n()
  const h = HELP[lang] ?? HELP.pt
  return (
    <div className="screen">
      <header className="topbar">
        <a className="btn btn-ghost back-btn" href={href({ name: 'home' })} aria-label={t('editor.back')}>
          <Icon name="back" />
          <span className="back-label">{t('editor.back')}</span>
        </a>
        <h2 style={{ fontSize: 18 }}>{h.title}</h2>
      </header>
      <main className="container help">
        <p className="muted help-intro">{h.intro}</p>

        <section className="card help-quick">
          <h3>
            <Icon name="play" /> {h.quick}
          </h3>
          <ol>
            {h.quickSteps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <a className="btn btn-primary" href={href({ name: 'home' })}>
            <Icon name="plus" /> {t('home.new')}
          </a>
        </section>

        <nav className="chip-row help-toc" aria-label={h.title}>
          {h.sections.map((s) => (
            <a
              key={s.id}
              className="chip"
              href={`#/ajuda`}
              onClick={(e) => {
                e.preventDefault()
                const el = document.getElementById('ajuda-' + s.id)
                if (el instanceof HTMLDetailsElement) el.open = true
                el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }}
            >
              <Icon name={s.icon} /> {s.title}
            </a>
          ))}
        </nav>

        {h.sections.map((s, i) => (
          <details key={s.id} id={'ajuda-' + s.id} className="card help-section" open={i === 0}>
            <summary>
              <Icon name={s.icon} />
              <span>{s.title}</span>
            </summary>
            <ol>
              {s.steps.map((st) => (
                <li key={st}>{st}</li>
              ))}
            </ol>
          </details>
        ))}

        <section className="help-faq">
          <h3>{h.faqTitle}</h3>
          {h.faq.map(([q, a]) => (
            <details key={q} className="card help-section">
              <summary>
                <Icon name="info" />
                <span>{q}</span>
              </summary>
              <p className="muted">{a}</p>
            </details>
          ))}
        </section>
        <SiteFooter />
      </main>
    </div>
  )
}
