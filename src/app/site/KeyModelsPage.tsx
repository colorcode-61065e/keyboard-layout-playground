import { useTranslation } from 'react-i18next'
import { PRODUCTION_PAGES } from '../productionRouting'
import { PhotoPlaceholder, SitePage } from './SitePage'

// Set each model's MakerWorld URL here; an empty string shows the link as not set yet.
const MODELS: readonly { readonly makerWorldUrl: string }[] = [
  { makerWorldUrl: '' },
  { makerWorldUrl: '' },
  { makerWorldUrl: '' },
]

export function KeyModelsPage() {
  const { t } = useTranslation()
  return <SitePage className="site-models" title={t('site.models.title')} lead={t('site.models.lead')}>
    <ul className="site-model-list">
      {MODELS.map(({ makerWorldUrl }, index) => <li key={index} className="site-model">
        <PhotoPlaceholder label={t('site.keys.photo')} />
        <div className="site-model-body">
          <h2>{t('site.models.modelName')}</h2>
          <p className="site-placeholder-text">{t('site.models.modelText')}</p>
          {makerWorldUrl === ''
            ? <span className="site-button site-button-pending">{t('site.models.makerWorldPending')}</span>
            : <a className="site-button" href={makerWorldUrl} target="_blank" rel="noopener noreferrer">{t('site.models.makerWorld')}</a>}
        </div>
      </li>)}
    </ul>
    <p><a className="site-back-link" href={PRODUCTION_PAGES.keys.path}>{t('site.models.back')}</a></p>
  </SitePage>
}
