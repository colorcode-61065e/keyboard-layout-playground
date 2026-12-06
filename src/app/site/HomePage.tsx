import { useTranslation } from 'react-i18next'
import { PRODUCTION_PAGES } from '../productionRouting'
import { SiteCard, SitePage } from './SitePage'

export function HomePage() {
  const { t } = useTranslation()
  return <SitePage className="site-home" title={t('app.editor.brand')} lead={t('site.home.lead')}>
    <section className="site-section site-about" aria-labelledby="about-title">
      <h2 id="about-title">{t('site.home.aboutTitle')}</h2>
      <p className="site-placeholder-text">{t('site.home.aboutBody')}</p>
    </section>
    <section className="site-section" aria-labelledby="links-title">
      <h2 id="links-title">{t('site.home.linksTitle')}</h2>
      <ul className="site-links">
        <li><a href="https://x.com/CC_61065E" target="_blank" rel="noopener noreferrer">{t('site.home.x')}</a></li>
        <li className="site-placeholder-text">{t('site.home.otherLink')}</li>
      </ul>
    </section>
    <div className="site-card-grid site-entrances">
      <SiteCard href={PRODUCTION_PAGES.keys.path} title={t('site.keys.title')} text={t('site.home.keysText')} />
      <SiteCard href={PRODUCTION_PAGES.apps.path} title={t('site.apps.title')} text={t('site.home.appsText')} />
    </div>
  </SitePage>
}
