import type { AppLocale } from './i18n/languagePreference'

const FEEDBACK_FORM_URLS: Readonly<Record<AppLocale, string>> = {
  ja: 'https://docs.google.com/forms/d/e/1FAIpQLSeDshS5aq7DSN7V9MySteTbAzmjWxIZHg2tlpduuZX40bnycw/viewform',
  en: 'https://docs.google.com/forms/d/e/1FAIpQLScp5xNXMTeG0vSNpdAsrkqkQ1cKYl6TA4pO7ylRjnG8G9jL5w/viewform',
}

/** Keyboard Layout Playground feedback form in the current UI language; English is the fallback. */
export function feedbackFormUrl(resolvedLanguage: string | undefined): string {
  return resolvedLanguage === 'ja' ? FEEDBACK_FORM_URLS.ja : FEEDBACK_FORM_URLS.en
}
