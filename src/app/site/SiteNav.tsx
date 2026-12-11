import './siteNav.css'
import { useTranslation } from 'react-i18next'
import { PRODUCTION_PAGES, type ProductionPage } from '../productionRouting'
import { LanguageSelect } from '../../shared/i18n/LanguageSelect'

export const REPOSITORY_URL = 'https://github.com/colorcode-61065e/keyboard-layout-playground'

/**
 * The navigation shared by the Playground, the guide and the TOML editor. It is a plain bar at the top of the page,
 * not a sticky one, so it scrolls away and leaves the Playground canvas its full height while
 * editing. The language select sits here, beside GitHub, for every page; the phone layouts that hide this
 * bar carry it in their menu instead.
 */
export function SiteNav({ page }: { page: ProductionPage }) {
  const { t } = useTranslation()
  const current = (target: ProductionPage) => target === page ? 'page' as const : undefined
  return <header className="site-nav">
    <nav className="site-nav-inner" aria-label={t('site.nav.label')}>
      <a className="site-nav-brand" href={PRODUCTION_PAGES['layout-sandbox'].path}
        aria-current={current('layout-sandbox')}>{t('site.nav.playground')}</a>
      <ul className="site-nav-links">
        <li><a href={PRODUCTION_PAGES['toml-guide'].path} aria-current={current('toml-guide')}>{t('site.nav.guide')}</a></li>
        <li><a href={PRODUCTION_PAGES['toml-editor'].path} aria-current={current('toml-editor')}>{t('site.nav.editor')}</a></li>
      </ul>
      <div className="site-nav-trailing">
        <LanguageSelect />
        <a className="site-nav-external" href={REPOSITORY_URL} target="_blank" rel="noopener noreferrer">GitHub</a>
      </div>
    </nav>
  </header>
}
