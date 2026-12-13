import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuLink, MenuSection } from '../../shared/ui/MobileTopBar'
import { StudioIcon, type StudioIconName } from '../../shared/ui/StudioIcon'
import { PRODUCTION_PAGES, type ProductionPage } from '../productionRouting'
import { REPOSITORY_URL } from './SiteNav'

const PAGE_ICONS: Readonly<Record<ProductionPage, StudioIconName>> = {
  'layout-sandbox': 'keyboard', 'toml-guide': 'book', 'toml-editor': 'code',
}

/** The phone menu's "Pages" section; the current page is marked with aria-current. */
export function SitePagesMenu({ page }: { page: ProductionPage }) {
  const { t } = useTranslation()
  const label: Readonly<Record<ProductionPage, string>> = {
    'layout-sandbox': t('site.pages.playground'), 'toml-guide': t('site.nav.guide'), 'toml-editor': t('site.nav.editor'),
  }
  return <MenuSection label={t('site.menu.pages')}>
    {(Object.keys(PAGE_ICONS) as ProductionPage[]).map(target => <MenuLink key={target} href={PRODUCTION_PAGES[target].path}
      icon={PAGE_ICONS[target]} current={target === page}>{label[target]}</MenuLink>)}
  </MenuSection>
}

/** The bottom row of the phone menu: the language select and the GitHub link. */
export function SiteMenuFooter({ languageSelect }: { languageSelect: ReactNode }) {
  return <div className="mobile-menu-footer">
    {languageSelect}
    <a className="mobile-menu-item" href={REPOSITORY_URL} target="_blank" rel="noopener noreferrer"><span>GitHub</span>
      <StudioIcon name="external" size={18} /></a>
  </div>
}
