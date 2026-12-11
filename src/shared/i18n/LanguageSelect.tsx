import { useTranslation } from 'react-i18next'
import type { AppLocale } from './languagePreference'
import { useAppLanguage } from './languageContext'
import './languageSelect.css'

export function LanguageSelect() {
  const { t } = useTranslation()
  const { locale, blocked, request } = useAppLanguage()
  return <label className="app-language-select" data-display-preference-intent>
    <span>{t('app.language.label')}</span>
    <select aria-label={t('app.language.label')} value={locale} disabled={blocked}
      onKeyDown={event => event.stopPropagation()}
      onChange={event => request(event.target.value as AppLocale)}>
      <option value="ja">{t('app.language.ja')}</option>
      <option value="en">{t('app.language.en')}</option>
    </select>
  </label>
}
