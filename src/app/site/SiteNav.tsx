import './siteNav.css'
import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { PRODUCTION_PAGES, type ProductionPage } from '../productionRouting'
import { LanguageSelect } from '../../shared/i18n/LanguageSelect'
import { StudioIcon } from '../../shared/ui/StudioIcon'
import { COLLAPSIBLE_LABEL, ICON_TOOLTIP_SCOPE } from '../../shared/ui/IconTooltips'

export const REPOSITORY_URL = 'https://github.com/colorcode-61065e/keyboard-layout-playground'

const PAGES = ['layout-sandbox', 'toml-guide', 'toml-editor'] as const satisfies readonly ProductionPage[]

/**
 * The navigation shared by the Playground, the guide and the TOML editor on a PC: a card floating 12px from the
 * top of the screen, not a sticky one, with the product name, the three pages (the current one lavender), the
 * page's own actions, the language select and GitHub. A page puts its actions in through the two slots (right
 * of the product name, and before the language select); empty slots take no room. The phone layouts hide it
 * and carry the same links in their menu.
 */
export function SiteNav({ page, brandSlotRef, actionsSlotRef }: {
  page: ProductionPage
  brandSlotRef?: Ref<HTMLDivElement>
  actionsSlotRef?: Ref<HTMLDivElement>
}) {
  const { t } = useTranslation()
  const label: Readonly<Record<ProductionPage, string>> = {
    'layout-sandbox': t('site.pages.playground'), 'toml-guide': t('site.nav.guide'), 'toml-editor': t('site.nav.editor'),
  }
  return <header className="site-nav">
    <nav className="site-nav-inner" aria-label={t('site.nav.label')} {...{ [ICON_TOOLTIP_SCOPE]: '' }}>
      <div className="site-nav-brand-group">
        <span className="site-nav-brand">{t('site.nav.playground')}</span>
        <div ref={brandSlotRef} className="site-nav-slot site-nav-brand-slot" />
      </div>
      <ul className="site-nav-links">{PAGES.map(target => <li key={target}><a href={PRODUCTION_PAGES[target].path}
        aria-current={target === page ? 'page' : undefined}>{label[target]}</a></li>)}</ul>
      <div ref={actionsSlotRef} className="site-nav-slot site-nav-actions" />
      <div className="site-nav-trailing">
        <span className="site-nav-divider" aria-hidden="true" />
        <LanguageSelect />
        <a className="site-nav-external" href={REPOSITORY_URL} target="_blank" rel="noopener noreferrer" aria-label="GitHub">
          <span {...{ [COLLAPSIBLE_LABEL]: '' }}>GitHub</span><StudioIcon name="external" size={18} /></a>
      </div>
    </nav>
  </header>
}
