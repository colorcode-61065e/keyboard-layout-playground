import { StrictMode, type ComponentType, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import { PageShell } from '../app/PageShell'
import { PageUnavailable } from '../app/PageUnavailable'
import { PRODUCTION_PAGES, type ProductionPage } from '../app/productionPages'
import { normalizeProductionLocation, resolveProductionRoute } from '../app/productionRouting'
import { claimPageRedirect, clearPageRedirect, goToPage } from '../app/pageRedirect'
import { initializeGoogleAnalytics } from '../app/googleAnalytics'
import { afterFirstPaint } from '../app/afterFirstPaint'
import { LanguageProvider } from '../shared/i18n/LanguageProvider'
import { appI18n } from '../shared/i18n/i18n'
import { readLanguagePreference } from '../shared/i18n/languagePreference'
import { resolveLegendFontPreset } from '../shared/legend-fonts/registry'
import { loadLegendFontFaces } from '../shared/legend-fonts/slices'

// What every page's entry shares: the language, the first render, and the faces loaded after the first paint.
const initialLocale = readLanguagePreference()
void appI18n.changeLanguage(initialLocale)
document.documentElement.lang = initialLocale

export function renderApplication(application: ReactNode) {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <LanguageProvider initialLocale={initialLocale}>{application}</LanguageProvider>
    </StrictMode>,
  )
  // Japanese text faces load once the page has painted for the first time (see styles/fonts-ja.css): until
  // then Japanese text shows in the system font. Neutral's legend faces come with them: they share the body's
  // Noto Sans JP files, and every other preset falls back to them.
  afterFirstPaint(() => {
    void import('../styles/fonts-ja.css')
    void loadLegendFontFaces(resolveLegendFontPreset('neutral'))
  })
}

/**
 * Starts a production page from its own HTML: `expected` is the page this HTML is for, and `Page` its component.
 * When the URL names another page (the server answered with this HTML, its routing not in effect), it goes to that
 * page's URL, keeping the query and the hash, so the server can answer with the right HTML; once only (see
 * pageRedirect.ts), after which it shows a link to the page instead of going round.
 */
export function startProductionPage(expected: ProductionPage, Page: ComponentType) {
  // Decided before the URL is rewritten: going to a rewritten URL that differs only after # would not load it.
  const route = resolveProductionRoute(new URL(window.location.href))
  const target = route.canonicalUrl ?? window.location.pathname + window.location.search + window.location.hash
  if (route.page !== expected && claimPageRedirect(target)) {
    goToPage(target)
    return
  }
  if (route.page === expected) clearPageRedirect()
  const page = normalizeProductionLocation(window.location, window.history)
  // The HTML carries the page's title; the page sets it again before measurement.
  document.title = PRODUCTION_PAGES[page].title
  initializeGoogleAnalytics()
  renderApplication(<PageShell page={page} Page={page === expected ? Page : () => <PageUnavailable href={target} />} />)
}
