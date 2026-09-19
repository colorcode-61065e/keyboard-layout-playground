import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { validateKeyboardLayout } from '../core/validation/layout'
import { exportKle } from '../core/io/kle/export'
import { createSettingsShowcaseLayout } from '../features/layout-editor/settings/showcaseFixtures'
import { DisplayPreferenceEditor } from './DisplayPreferenceEditor'
import { IssueList } from '../features/layout-editor/io/IssueList'
import type { TomlImportIssue } from '../core/io/toml/types'

function representativeIssues(): readonly TomlImportIssue[] {
  const layout = createSettingsShowcaseLayout()
  delete layout.keys[0].switchMount
  const switchWarning = validateKeyboardLayout(layout).find(issue => issue.code === 'switch.missing')
  const exported = exportKle(layout)
  const groupWarning = exported.issues.find(issue => issue.code === 'kle.export.groups_loss')
  return [switchWarning, groupWarning, {
    severity: 'warning', code: 'future.unknown_issue', path: 'future.value',
    message: '<future-format> remains safe, literal original text.',
  }].filter((issue): issue is TomlImportIssue => issue !== undefined)
}

export function I18nShowcase() {
  const { t } = useTranslation()
  const [fixture, setFixture] = useState(() => ({ layout: createSettingsShowcaseLayout(), session: {} }))
  const issues = useMemo(() => representativeIssues(), [])
  return <main className="settings-showcase i18n-showcase"><header><p>indiviJewel Studio · Layout Editor</p>
    <h1>{t('showcase.i18n.title')}</h1><span className="settings-review-status">{t('showcase.i18n.status')}</span>
    <p>{t('showcase.i18n.intro')}</p>
    <nav className="font-comparison-index" aria-label="i18n review sections">
      <a href="#i18n-settings">{t('showcase.i18n.settings')}</a>
      <a href="#i18n-issues">{t('showcase.i18n.issues')}</a>
      <a href="/?showcase=settings">Phase 11D Settings Showcase</a>
    </nav></header>
    <section id="i18n-settings" aria-labelledby="i18n-settings-heading"><h2 id="i18n-settings-heading">{t('showcase.i18n.settings')}</h2>
      <p>{t('showcase.i18n.stateHelp')}</p>
      <button type="button" onClick={() => setFixture({ layout: createSettingsShowcaseLayout(), session: {} })}>{t('showcase.i18n.reset')}</button>
      <DisplayPreferenceEditor layout={fixture.layout} documentSession={fixture.session} initialInspectorTab="settings"
        initialSelection={{ selectedKeyIds: [fixture.layout.keys[0]?.id].filter((id): id is string => id !== undefined), activeKeyId: fixture.layout.keys[0]?.id }}
        showLifecycleStatus />
    </section>
    <section id="i18n-issues" aria-labelledby="i18n-issues-heading"><h2 id="i18n-issues-heading">{t('showcase.i18n.issues')}</h2>
      <p>{t('showcase.i18n.knownIssues')}</p><IssueList issues={issues} kind="export" />
    </section>
  </main>
}
