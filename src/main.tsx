import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { LanguageProvider } from './app/i18n/LanguageProvider'
import { appI18n } from './app/i18n/i18n'
import { readLanguagePreference } from './app/i18n/languagePreference'
import { normalizeProductionLocation } from './app/productionRouting'
import { initializeGoogleAnalytics } from './app/googleAnalytics'

const initialLocale = readLanguagePreference()
void appI18n.changeLanguage(initialLocale)
document.documentElement.lang = initialLocale

function renderApplication(Application: typeof App) {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <LanguageProvider initialLocale={initialLocale}><Application /></LanguageProvider>
    </StrictMode>,
  )
}

if (import.meta.env.DEV) {
  void import('./DevelopmentApp.tsx').then(({ default: DevelopmentApp }) => renderApplication(DevelopmentApp))
} else {
  normalizeProductionLocation(window.location, window.history)
  initializeGoogleAnalytics()
  renderApplication(App)
}
