import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { LanguageProvider } from './shared/i18n/LanguageProvider'
import { appI18n } from './shared/i18n/i18n'
import { readLanguagePreference } from './shared/i18n/languagePreference'
import { PRODUCTION_PAGES, normalizeProductionLocation } from './app/productionRouting'
import { initializeGoogleAnalytics } from './app/googleAnalytics'

const initialLocale = readLanguagePreference()
void appI18n.changeLanguage(initialLocale)
document.documentElement.lang = initialLocale

function renderApplication(application: ReactNode) {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <LanguageProvider initialLocale={initialLocale}>{application}</LanguageProvider>
    </StrictMode>,
  )
  // Japanese text faces load after the first render (see styles/fonts-ja.css).
  void import('./styles/fonts-ja.css')
}

if (import.meta.env.DEV) {
  void import('./DevelopmentApp.tsx').then(({ default: DevelopmentApp }) => renderApplication(<DevelopmentApp />))
} else {
  const page = normalizeProductionLocation(window.location, window.history)
  // index.html carries the Playground's title; the guide sets its own before measurement.
  document.title = PRODUCTION_PAGES[page].title
  initializeGoogleAnalytics()
  renderApplication(<App page={page} />)
}
