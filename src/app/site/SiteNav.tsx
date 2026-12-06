import './siteNav.css'
import { useTranslation } from 'react-i18next'
import { LanguageSelect } from '../../shared/i18n/LanguageSelect'
import { PRODUCTION_PAGES, type ProductionPage } from '../productionRouting'

type SiteSection = 'keys' | 'apps'

const PAGE_SECTION: Readonly<Record<ProductionPage, SiteSection | null>> = {
  home: null,
  keys: 'keys',
  'keys-models': 'keys',
  apps: 'apps',
  'layout-sandbox': 'apps',
  'toml-guide': 'apps',
  'death-metal-logo-generator': 'apps',
}

const SECTION_PAGE: Readonly<Record<SiteSection, ProductionPage>> = { keys: 'keys', apps: 'apps' }

/**
 * The navigation shared by every Production page. It is a plain bar at the top of the page, not
 * a sticky one, so it scrolls away and leaves the Playground canvas its full height while editing.
 */
export function SiteNav({ page, languageSelect }: { page: ProductionPage, languageSelect: boolean }) {
  const { t } = useTranslation()
  const current = (target: ProductionPage) => target === page ? 'page' as const
    : PAGE_SECTION[page] !== null && SECTION_PAGE[PAGE_SECTION[page]] === target ? 'true' as const : undefined
  return <header className="site-nav">
    <nav className="site-nav-inner" aria-label={t('site.nav.label')}>
      <a className="site-nav-brand" href={PRODUCTION_PAGES.home.path} aria-label={t('site.nav.home')}
        aria-current={current('home')}>{t('app.editor.brand')}</a>
      <ul className="site-nav-links">
        <li><a href={PRODUCTION_PAGES.keys.path} aria-current={current('keys')}>{t('site.nav.keys')}</a></li>
        <li><a href={PRODUCTION_PAGES.apps.path} aria-current={current('apps')}>{t('site.nav.apps')}</a></li>
      </ul>
      {languageSelect && <div className="site-nav-trailing"><LanguageSelect /></div>}
    </nav>
  </header>
}
