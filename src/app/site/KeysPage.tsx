import { useTranslation } from 'react-i18next'
import { PRODUCTION_PAGES } from '../productionRouting'
import { PhotoPlaceholder, SiteCard, SitePage } from './SitePage'

// Placeholder slots until the real works and photos are added.
const WORK_SLOTS = 6

export function KeysPage() {
  const { t } = useTranslation()
  return <SitePage className="site-keys" title={t('site.keys.title')} lead={t('site.keys.lead')}>
    <section className="site-section" aria-labelledby="works-title">
      <h2 id="works-title">{t('site.keys.worksTitle')}</h2>
      <ul className="site-gallery">
        {Array.from({ length: WORK_SLOTS }, (_, index) => <li key={index} className="site-gallery-item">
          <PhotoPlaceholder label={t('site.keys.photo')} />
          <span className="site-card-title">{t('site.keys.workName')}</span>
          <span className="site-card-text site-placeholder-text">{t('site.keys.workText')}</span>
        </li>)}
      </ul>
    </section>
    <div className="site-card-grid">
      <SiteCard href={PRODUCTION_PAGES['keys-models'].path} title={t('site.models.title')} text={t('site.keys.modelsText')} />
    </div>
  </SitePage>
}
