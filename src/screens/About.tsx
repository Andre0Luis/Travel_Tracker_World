import { useI18n } from '../i18n'
import { href } from '../router'
import { Icon } from '../components/Icons'
import { Symbol } from '../components/Logo'
import { AUTHOR_SITE, SiteFooter } from '../components/SiteFooter'

const CREDITS: [string, string][] = [
  ['OpenStreetMap', 'https://www.openstreetmap.org/copyright'],
  ['OpenFreeMap', 'https://openfreemap.org'],
  ['MapLibre', 'https://maplibre.org'],
  ['Photon (komoot)', 'https://photon.komoot.io'],
  ['Nominatim (OpenStreetMap)', 'https://nominatim.openstreetmap.org'],
  ['GeoNames (CC BY 4.0)', 'https://www.geonames.org'],
  ['Wikidata (CC0)', 'https://www.wikidata.org'],
  ['Open-Meteo', 'https://open-meteo.com'],
  ['Sentinel-2 cloudless 2016 (EOX, CC BY 4.0)', 'https://s2maps.eu'],
  ['AWS Terrain Tiles', 'https://registry.opendata.aws/terrain-tiles/'],
  ['Lucide', 'https://lucide.dev'],
  ['Mediabunny', 'https://mediabunny.dev'],
]

export default function About() {
  const { t } = useI18n()
  return (
    <div className="screen">
      <header className="topbar">
        <a className="btn btn-ghost back-btn" href={href({ name: 'home' })} aria-label={t('editor.back')}>
          <Icon name="back" />
          <span className="back-label">{t('editor.back')}</span>
        </a>
        <h2 style={{ fontSize: 18 }}>{t('about.title')}</h2>
      </header>
      <main className="container about">
        <section className="about-hero">
          <Symbol className="about-symbol" />
          <h1>Travel Tracker World</h1>
          <p className="tagline">Every Second Counts</p>
          <p>{t('about.intro')}</p>
        </section>

        <section className="card about-block">
          <h3>
            <Icon name="mountain" /> {t('about.mountains.title')}
          </h3>
          <p className="muted">{t('about.mountains.body')}</p>
        </section>

        <section className="card about-block">
          <h3>
            <Icon name="info" /> {t('about.privacy.title')}
          </h3>
          <ul className="muted">
            <li>{t('about.privacy.local')}</li>
            <li>{t('about.privacy.search')}</li>
            <li>{t('about.privacy.account')}</li>
            <li>{t('about.privacy.presence')}</li>
            <li>{t('about.privacy.backup')}</li>
          </ul>
        </section>

        <section className="card about-block author">
          <h3>
            <Icon name="user" /> {t('about.author.title')}
          </h3>
          <p>
            <strong>André Luis Teixeira</strong> · Platform Engineer
          </p>
          <p className="muted">{t('about.author.body')}</p>
          <a className="btn" href={AUTHOR_SITE} target="_blank" rel="noopener noreferrer">
            <Icon name="external" /> andreluisteixeira.dev
          </a>
        </section>

        <section className="about-block credits">
          <h3>{t('about.credits')}</h3>
          <p className="small muted">
            {CREDITS.map(([name, url], i) => (
              <span key={name}>
                {i > 0 && ' · '}
                <a href={url} target="_blank" rel="noopener noreferrer">
                  {name}
                </a>
              </span>
            ))}
          </p>
        </section>
        <SiteFooter />
      </main>
    </div>
  )
}
