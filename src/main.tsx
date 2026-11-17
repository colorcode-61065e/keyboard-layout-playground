import { StrictMode, type ReactNode } from 'react'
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

function renderApplication(application: ReactNode) {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <LanguageProvider initialLocale={initialLocale}>{application}</LanguageProvider>
    </StrictMode>,
  )
}

if (import.meta.env.DEV) {
  void import('./DevelopmentApp.tsx').then(({ default: DevelopmentApp }) => renderApplication(<DevelopmentApp />))
} else {
  const page = normalizeProductionLocation(window.location, window.history)
  initializeGoogleAnalytics()
  renderApplication(<App page={page} />)
}
