import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DisplayPreferenceEditor } from './DisplayPreferenceEditor'
import { createInitialLayout } from '../features/layout-editor/editor/initialLayout'
import type { ImportInput } from '../features/layout-editor/io/importSession'
import { readEditorSessionRecovery, writeEditorSessionRecovery } from './editorSessionRecovery'
import { importToml, type TomlImportIssue } from '../core/io/toml/import'
import type { KeyboardLayout } from '../core/model/layout'
import { LanguageSelect } from '../shared/i18n/LanguageSelect'
import { feedbackFormUrl } from '../shared/feedbackForm'
import { clearTomlHandoff, readTomlHandoff } from '../shared/tomlHandoff'
import { PRODUCTION_PAGES } from './productionRouting'
import { SiteMenuFooter, SitePagesMenu } from './site/SiteMenu'

interface StartingDocument {
  layout: KeyboardLayout
  pendingImport?: ImportInput
  /** Warnings of TOML loaded straight away, shown as they would be in the Import dialog. */
  importIssues?: readonly TomlImportIssue[]
}

/**
 * TOML handed over in the URL fragment (the guide's "Open in Playground") loads straight away when
 * this tab has no work to lose. When it has, the Import dialog opens with the TOML validated,
 * so replacing the current layout and its history still needs the user's confirmation.
 */
function resolveStartingDocument(hash: string, source: string): StartingDocument {
  const recovered = readEditorSessionRecovery()
  const toml = readTomlHandoff(hash)
  if (toml === undefined) return { layout: recovered ?? createInitialLayout() }
  const imported = importToml(toml)
  if (imported.ok && recovered === undefined) {
    writeEditorSessionRecovery(imported.layout)
    return { layout: imported.layout, importIssues: imported.issues }
  }
  return { layout: recovered ?? createInitialLayout(), pendingImport: { format: 'toml', text: toml, source } }
}

function PlaygroundCredit() {
  const { t } = useTranslation()
  return <span className="editor-page-brand-line"><span className="editor-page-brand">{t('app.editor.brand')}</span>
    <span className="editor-page-credit">by <a href="https://x.com/CC_61065E" target="_blank" rel="noopener noreferrer"
      aria-label={t('app.editor.authorLink')}>kiyu</a></span></span>
}

/** What the page is for. Under the heading on a PC; in the "About this page" sheet on a phone. */
function PlaygroundIntro() {
  const { t, i18n } = useTranslation()
  const feedbackUrl = feedbackFormUrl(i18n.resolvedLanguage)
  return <div className="editor-page-intro">
    <p className="editor-intro-lead">{t('app.editor.intro.lead1')} {t('app.editor.intro.lead2')}</p>
    <ul>
      <li>{t('app.editor.intro.template')}</li>
      <li>{t('app.editor.intro.edit')}</li>
      <li>{t('app.editor.intro.export')}</li>
      <li>{t('app.editor.intro.settings')}</li>
      <li>{t('app.editor.intro.tomlGuidePrefix')}<a href={PRODUCTION_PAGES['toml-guide'].path} target="_blank" rel="noopener">
        {t('app.editor.intro.tomlGuideLink')}
      </a>{t('app.editor.intro.tomlGuideSuffix')}</li>
      <li>{t('app.editor.intro.feedbackPrefix')}<a href={feedbackUrl} target="_blank" rel="noopener noreferrer">
        {t('app.editor.intro.feedbackLink')}
      </a>{t('app.editor.intro.feedbackSuffix')}</li>
    </ul>
  </div>
}

export function LayoutEditorPage() {
  const { t } = useTranslation()
  const [start, setStart] = useState(() => ({ ...resolveStartingDocument(window.location.hash, t('app.editor.guideSource')), generation: 0 }))
  const guideSource = t('app.editor.guideSource')
  useEffect(() => {
    clearTomlHandoff(window.location, window.history)
    // A handoff URL opened in a tab that already shows the Playground only changes the fragment.
    // It is received exactly as on a fresh load: straight in when this tab has no work to lose,
    // otherwise through the Import dialog over the current layout and its history.
    const receive = () => {
      if (readTomlHandoff(window.location.hash) === undefined) return
      const next = resolveStartingDocument(window.location.hash, guideSource)
      clearTomlHandoff(window.location, window.history)
      setStart(current => next.pendingImport === undefined
        ? { ...next, generation: current.generation + 1 }
        : { ...current, pendingImport: next.pendingImport })
    }
    window.addEventListener('hashchange', receive)
    return () => window.removeEventListener('hashchange', receive)
  }, [guideSource])
  return <main className="layout-editor-page"><header>
    <h1 className="editor-page-title" aria-label="indiviJewel Box by kiyu Keyboard Layout Playground"><PlaygroundCredit />
      <span className="editor-page-name">{t('app.editor.title')}</span></h1>
    <PlaygroundIntro />
  </header><DisplayPreferenceEditor key={start.generation} layout={start.layout} initialImport={start.pendingImport} initialImportIssues={start.importIssues} onLayoutChange={writeEditorSessionRecovery}
    utilityTrailing={<LanguageSelect />} phone={{
      pageTitle: t('site.pages.playground'),
      pagesMenu: <SitePagesMenu page="layout-sandbox" />,
      menuFooter: <SiteMenuFooter languageSelect={<LanguageSelect />} />,
      about: <div className="editor-about"><p><PlaygroundCredit /></p><PlaygroundIntro /></div>,
    }} /></main>
}
