import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { validateKeyboardLayout } from '../core/validation/layout'
import { exportKle } from '../core/io/kle/export'
import { createSettingsShowcaseLayout } from '../features/layout-editor/settings/showcaseFixtures'
import { DisplayPreferenceEditor } from './DisplayPreferenceEditor'
import { IssueList } from '../features/layout-editor/io/IssueList'
import type { TomlImportIssue } from '../core/io/toml/types'
import { createPropertyShowcaseCases } from '../features/layout-editor/inspector/showcaseFixtures'
import { createEntityShowcaseLayout, createEntityShowcaseCases } from '../features/layout-editor/entities/showcaseFixtures'
import { createDefaultLayout } from '../core/model/defaults'
import type { SelectionState } from '../core/editor/selectionState'
import type { KeyboardLayout } from '../core/model/layout'
import { IO_SAMPLES } from '../features/layout-editor/io/showcaseSamples'

type I18nFixtureId = 'single' | 'multiSame' | 'multiMixed' | 'none' | 'entities' | 'empty'
interface I18nFixture { id: I18nFixtureId; layout: KeyboardLayout; selection?: SelectionState; session: object }
const I18N_FIXTURE_IDS: readonly I18nFixtureId[] = ['single', 'multiSame', 'multiMixed', 'none', 'entities', 'empty']

function createI18nFixture(id: I18nFixtureId): I18nFixture {
  const property = createPropertyShowcaseCases()
  const entities = createEntityShowcaseCases()
  if (id === 'single') {
    const item = property.find(value => value.id === 'formal-u')!
    return { id, layout: item.layout, selection: item.initialSelection, session: {} }
  }
  if (id === 'multiSame') {
    const item = entities.find(value => value.id === 'multi-same')!
    return { id, layout: item.layout, selection: item.initialSelection, session: {} }
  }
  if (id === 'multiMixed') {
    const item = property.find(value => value.id === 'multi')!
    return { id, layout: item.layout, selection: item.initialSelection, session: {} }
  }
  if (id === 'none') {
    const item = property.find(value => value.id === 'none')!
    return { id, layout: item.layout, session: {} }
  }
  if (id === 'entities') return { id, layout: createEntityShowcaseLayout(), selection: { selectedKeyIds: ['key-missing'], activeKeyId: 'key-missing' }, session: {} }
  return { id, layout: createDefaultLayout({ name: 'i18n-empty-layout' }), session: {} }
}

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
  const [fixture, setFixture] = useState(() => createI18nFixture('single'))
  const issues = useMemo(() => representativeIssues(), [])
  return <main className="settings-showcase i18n-showcase"><header><p>indiviJewel Studio · Layout Editor</p>
    <h1>{t('showcase.i18n.title')}</h1><span className="settings-review-status">{t('showcase.i18n.status')}</span>
    <p>{t('showcase.i18n.intro')}</p>
    <nav className="font-comparison-index" aria-label={t('showcase.i18n.reviewSections')}>
      <a href="#i18n-settings">{t('showcase.i18n.settings')}</a>
      <a href="#i18n-issues">{t('showcase.i18n.issues')}</a>
      <a href="/?showcase=settings">{t('app.nav.settings')}</a>
    </nav></header>
    <section id="i18n-settings" aria-labelledby="i18n-settings-heading"><h2 id="i18n-settings-heading">{t('showcase.i18n.settings')}</h2>
      <p>{t('showcase.i18n.stateHelp')}</p>
      <div className="i18n-fixture-controls"><label><span>{t('showcase.i18n.fixture')}</span><select value={fixture.id}
        onChange={event => setFixture(createI18nFixture(event.target.value as I18nFixtureId))}>
        {I18N_FIXTURE_IDS.map(id => <option key={id} value={id}>{t(`showcase.i18n.fixtures.${id}`)}</option>)}</select></label>
        <button type="button" onClick={() => setFixture(createI18nFixture(fixture.id))}>{t('showcase.i18n.reset')}</button></div>
      <p>{t('showcase.i18n.fixtureHelp')}</p><p>{t('showcase.i18n.modalHelp')}</p>
      <DisplayPreferenceEditor layout={fixture.layout} documentSession={fixture.session} initialInspectorTab="selection"
        initialSelection={fixture.selection} importSamples={IO_SAMPLES} showLifecycleStatus />
    </section>
    <section id="i18n-issues" aria-labelledby="i18n-issues-heading"><h2 id="i18n-issues-heading">{t('showcase.i18n.issues')}</h2>
      <p>{t('showcase.i18n.knownIssues')}</p><IssueList issues={issues} kind="export" />
    </section>
  </main>
}
