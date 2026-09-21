import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DisplayPreferenceEditor } from './DisplayPreferenceEditor'
import { createInitialLayout } from './initialLayout'
import { readEditorSessionRecovery, writeEditorSessionRecovery } from './editorSessionRecovery'

export function LayoutEditorPage() {
  const { t } = useTranslation()
  const [layout] = useState(() => readEditorSessionRecovery() ?? createInitialLayout())
  return <main className="layout-editor-page"><header><p>indiviJewel Studio</p><h1>{t('app.editor.title')}</h1>
    <p>{t('app.editor.intro')}</p>
  </header><DisplayPreferenceEditor layout={layout} onLayoutChange={writeEditorSessionRecovery} /></main>
}
