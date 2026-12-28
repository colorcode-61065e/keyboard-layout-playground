import '../shared/i18n/showcaseResources'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { validateKeyboardLayout } from '../core/validation/layout'
import { exportKle } from '../core/io/kle/export'
import { importKle } from '../core/io/kle/import'
import { importToml } from '../core/io/toml/import'
import { DisplayPreferenceEditor } from './DisplayPreferenceEditor'
import { IssueList } from '../features/layout-editor/io/IssueList'
import type { TomlImportIssue } from '../core/io/toml/types'
import { createPropertyShowcaseCases } from '../features/layout-editor/inspector/showcaseFixtures'
import { createEntityShowcaseLayout, createEntityShowcaseCases } from '../features/layout-editor/entities/showcaseFixtures'
import { createDefaultGroup, createDefaultKey, createDefaultLayout, createDefaultTag } from '../core/model/defaults'
import type { SelectionState } from '../core/editor/selectionState'
import type { KeyboardLayout } from '../core/model/layout'
import { IO_SAMPLES } from '../features/layout-editor/io/showcaseSamples'
import { UiMessage } from '../features/layout-editor/feedback/UiMessage'
import type { UiMessageDescriptor } from '../features/layout-editor/feedback/uiMessageDescriptor'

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

function semanticIssues(): readonly TomlImportIssue[] {
  const layout = createDefaultLayout({ name: 'diagnostics-semantic' })
  const first = createDefaultKey({ id: 'duplicate-key', position: { x: 0, y: 0 }, primary: { width: 0.84, height: 1 }, profile: 'DSA' })
  delete first.switchMount
  first.keycapStyle = { profile: 'DSA', profileRow: 2, color: 'not-a-color' }
  first.groupId = 'missing-group'
  first.tagIds = ['missing-tag', 'missing-tag']
  const second = createDefaultKey({ id: 'duplicate-key', position: { x: 1, y: 0 }, primary: { width: 1, height: 1 }, profile: 'SA' })
  second.keycapStyle = { profile: 'SA', profileRow: 9, color: '#FFFFFF' }
  layout.keys = [first, second]
  return validateKeyboardLayout(layout)
}

function tomlIssues(): readonly TomlImportIssue[] {
  const inputs = [
    '[',
    'version = 1\nunknown = true',
    'version = "1"',
    'version = 1\n[editor]\nsnap_mode = "other"',
    'version = 2',
    'version = 1\n[defaults.key]\nprofile = "DSA"\nbase_color = "#000000"',
    'version = 1\n[[group]]\nid = "same"\n[[group]]\nid = "same"',
    'version = 1\n[[key]]\nposition = [0, 0]',
  ]
  return inputs.flatMap(text => importToml(text).issues)
}

function kleIssues(): readonly TomlImportIssue[] {
  const imports = [
    importKle('['),
    importKle('{}'),
    importKle(JSON.stringify([[{ p: 'unknown-profile', sm: 'unknown-mount' }, 'A']])),
    importKle(JSON.stringify([{ background: 5 }, ['A']])),
  ]
  const layout = createDefaultLayout({ name: 'diagnostics-kle' })
  const key = createDefaultKey({ id: 'jewel-key', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 }, profile: 'JEWEL' })
  key.switchMount = 'other'
  key.groupId = 'group-1'
  key.tagIds = ['tag-1']
  key.legend.colors['top-left'] = '#FF0000'
  layout.keys = [key]
  layout.groups = [createDefaultGroup('group-1', 'Group')]
  layout.tags = [createDefaultTag('tag-1', 'Tag')]
  layout.editor.snapMode = 'free'
  return [...imports.flatMap(result => result.issues), ...exportKle(layout).issues]
}

function fallbackIssues(): readonly TomlImportIssue[] {
  const syntax = importToml('[').issues[0]
  return [{ severity: 'warning', code: 'future.unknown_issue', path: 'future.value',
    message: '<future-format> remains safe, literal original text.', entityId: '<b>literal-id</b>' },
  { severity: 'warning', code: 'toml.enum', path: 'editor.snap_mode',
    message: 'Expected one of: grid, relative-grid, free.' },
  ...(syntax ? [syntax] : [])]
}

const NOTIFICATION_FIXTURES: readonly UiMessageDescriptor[] = [
  { code: 'lifecycle-keys-copied', kind: 'status', values: { count: 2 } },
  { code: 'lifecycle-invalid-paste-offset', kind: 'alert' },
  { code: 'clipboard-success', kind: 'status' },
  { code: 'clipboard-busy', kind: 'alert' },
  { code: 'clipboard-unavailable', kind: 'alert' },
  { code: 'clipboard-failed', kind: 'alert', detail: '<Clipboard API denied>' },
  { code: 'download-started', kind: 'status', values: { format: 'SVG', filename: 'fixture-layout.svg' } },
  { code: 'download-failed', kind: 'alert', detail: '<Browser download blocked>' },
  { code: 'file-read-failed', kind: 'alert', detail: '<File.text rejected>' },
  { code: 'validation-exception', kind: 'alert', detail: '<unexpected validation failure>' },
  { code: 'output-selected', kind: 'status' },
  { code: 'output-selected-narrow', kind: 'status' },
  { code: 'output-selected-only', kind: 'status' },
]

export function I18nShowcase() {
  const { t } = useTranslation()
  const [fixture, setFixture] = useState(() => createI18nFixture('single'))
  const diagnostics = useMemo(() => ({ semantic: semanticIssues(), toml: tomlIssues(), kle: kleIssues(), fallback: fallbackIssues() }), [])
  return <main className="settings-showcase i18n-showcase"><header><p>indiviJewel Box · Layout Editor</p>
    <h1>{t('showcase.i18n.title')}</h1><span className="settings-review-status">{t('showcase.i18n.status')}</span>
    <p>{t('showcase.i18n.intro')}</p>
    <nav className="font-comparison-index" aria-label={t('showcase.i18n.reviewSections')}>
      <a href="#i18n-settings">{t('showcase.i18n.settings')}</a>
      <a href="#i18n-diagnostics">{t('showcase.i18n.diagnostics')}</a>
      <a href="#i18n-notifications">{t('showcase.i18n.notifications')}</a>
      <a href="#i18n-fallback">{t('showcase.i18n.fallback')}</a>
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
    <section id="i18n-diagnostics" aria-labelledby="i18n-diagnostics-heading"><h2 id="i18n-diagnostics-heading">{t('showcase.i18n.diagnostics')}</h2>
      <p>{t('showcase.i18n.knownIssues')}</p>
      <h3>{t('showcase.i18n.semanticDiagnostics')}</h3><IssueList issues={diagnostics.semantic} />
      <h3>{t('showcase.i18n.tomlDiagnostics')}</h3><IssueList issues={diagnostics.toml} />
      <h3>{t('showcase.i18n.kleDiagnostics')}</h3><IssueList issues={diagnostics.kle} kind="export" />
    </section>
    <section id="i18n-notifications" aria-labelledby="i18n-notifications-heading"><h2 id="i18n-notifications-heading">{t('showcase.i18n.notifications')}</h2>
      <p>{t('showcase.i18n.notificationsPending')}</p><ul className="i18n-notification-fixtures">{NOTIFICATION_FIXTURES.map(message =>
        <li key={message.code}><code>{message.code}</code><UiMessage message={message} /></li>)}</ul>
    </section>
    <section id="i18n-fallback" aria-labelledby="i18n-fallback-heading"><h2 id="i18n-fallback-heading">{t('showcase.i18n.fallback')}</h2>
      <p>{t('showcase.i18n.fallbackHelp')}</p><IssueList issues={diagnostics.fallback} />
    </section>
  </main>
}
