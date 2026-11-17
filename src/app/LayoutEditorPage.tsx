import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DisplayPreferenceEditor } from './DisplayPreferenceEditor'
import { createInitialLayout } from '../features/layout-editor/editor/initialLayout'
import { readEditorSessionRecovery, writeEditorSessionRecovery } from './editorSessionRecovery'
import { LanguageSelect } from '../shared/i18n/LanguageSelect'

const JAPANESE_FEEDBACK_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSeDshS5aq7DSN7V9MySteTbAzmjWxIZHg2tlpduuZX40bnycw/viewform'
const ENGLISH_FEEDBACK_URL = 'https://docs.google.com/forms/d/e/1FAIpQLScp5xNXMTeG0vSNpdAsrkqkQ1cKYl6TA4pO7ylRjnG8G9jL5w/viewform'

export function LayoutEditorPage() {
  const { t, i18n } = useTranslation()
  const feedbackUrl = i18n.resolvedLanguage === 'ja' ? JAPANESE_FEEDBACK_URL : ENGLISH_FEEDBACK_URL
  const [layout] = useState(() => readEditorSessionRecovery() ?? createInitialLayout())
  return <main className="layout-editor-page"><header>
    <h1 className="editor-page-title" aria-label="indiviJewel Studio by kiyu Keyboard Layout Sandbox"><span className="editor-page-brand-line"><span className="editor-page-brand">{t('app.editor.brand')}</span>
      <span className="editor-page-credit">by <a href="https://x.com/CC_61065E" target="_blank" rel="noopener noreferrer"
        aria-label={t('app.editor.authorLink')}>kiyu</a></span></span>
      <span className="editor-page-name">{t('app.editor.title')}</span></h1>
    <div className="editor-page-intro">
      <p className="editor-intro-lead">{t('app.editor.intro.lead1')} {t('app.editor.intro.lead2')}</p>
      <ul>
        <li>{t('app.editor.intro.template')}</li>
        <li>{t('app.editor.intro.edit')}</li>
        <li>{t('app.editor.intro.export')}</li>
        <li>{t('app.editor.intro.settings')}</li>
        <li>{t('app.editor.intro.feedbackPrefix')}<a href={feedbackUrl} target="_blank" rel="noopener noreferrer">
          {t('app.editor.intro.feedbackLink')}
        </a>{t('app.editor.intro.feedbackSuffix')}</li>
      </ul>
    </div>
  </header><DisplayPreferenceEditor layout={layout} onLayoutChange={writeEditorSessionRecovery}
    utilityTrailing={<LanguageSelect />} /></main>
}
