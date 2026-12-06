import { useTranslation } from 'react-i18next'
import { PRODUCTION_PAGES } from '../productionRouting'
import { SiteCard, SitePage } from './SitePage'

// Apps without an href are announced as coming soon; they have no page and no route yet.
export function AppsPage() {
  const { t } = useTranslation()
  return <SitePage className="site-apps" title={t('site.apps.title')} lead={t('site.apps.lead')}>
    <section className="site-section site-app-group" aria-labelledby="apps-klp-title">
      <h2 id="apps-klp-title">{t('site.apps.klpGroup')}</h2>
      <p>{t('site.apps.klpGroupText')}</p>
      <div className="site-card-grid">
        <SiteCard href={PRODUCTION_PAGES['layout-sandbox'].path} title={t('app.editor.title')} text={t('site.apps.playgroundText')} />
        <SiteCard href={PRODUCTION_PAGES['toml-guide'].path} title={t('site.apps.guideName')} text={t('site.apps.guideText')} />
        <SiteCard title={t('site.apps.viewerName')} text={t('site.apps.viewerText')} />
      </div>
    </section>
    <section className="site-section site-app-group" aria-labelledby="apps-death-metal-title">
      <h2 id="apps-death-metal-title">{t('site.apps.deathMetalGroup')}</h2>
      <p>{t('site.apps.deathMetalGroupText')}</p>
      <div className="site-card-grid">
        <SiteCard title={t('site.apps.deathMetalName')} text={t('site.apps.deathMetalText')} />
      </div>
    </section>
  </SitePage>
}
