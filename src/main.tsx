import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { LanguageProvider } from './app/i18n/LanguageProvider'
import { appI18n } from './app/i18n/i18n'
import { readLanguagePreference } from './app/i18n/languagePreference'

const initialLocale = readLanguagePreference()
void appI18n.changeLanguage(initialLocale)
document.documentElement.lang = initialLocale

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider initialLocale={initialLocale}><App /></LanguageProvider>
  </StrictMode>,
)
