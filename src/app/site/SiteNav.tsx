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
 * The GitHub mark, shown instead of "GitHub ↗" when a narrow navigation leaves only an icon. It is GitHub's own
 * filled logo, so it is drawn apart from the 2px-line StudioIcon set. Decorative: the link names itself.
 */
function GitHubMark() {
  return <svg className="site-nav-github-mark" aria-hidden="true" focusable="false" viewBox="0 0 16 16" width={20} height={20} fill="currentColor">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
  </svg>
}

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
          <span {...{ [COLLAPSIBLE_LABEL]: '' }}>GitHub</span><span className="site-nav-external-arrow"><StudioIcon name="external" size={18} /></span>
          <GitHubMark /></a>
      </div>
    </nav>
  </header>
}
