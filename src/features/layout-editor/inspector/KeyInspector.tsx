import type { LifecycleGroupActions } from '../lifecycle/useKeyLifecycle'
import { useId, useRef, useState } from 'react'
import type { DocumentOperation, DocumentTransactionStatus } from '../../../core/editor/documentTransaction'
import type { KeyPropertyOperation, PropertyTransactionStatus } from '../../../core/editor/propertyTransaction'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { Key, KeyboardLayout, StandardKeycapProfile, SwitchMount } from '../../../core/model/layout'
import { ColorField } from './ColorField'
import type { ValidationIssue } from '../../../core/validation/layout'
import { DraftTextField, NumericField, NumberField } from './DraftFields'
import { EditorSettingsPanel } from '../settings/EditorSettingsPanel'
import type { LegendFontPreferenceControl } from '../../../shared/legend-fonts/registry'
import { formatInspectorNumber, parseFiniteDraft, signedDegrees } from './measurement'
import { addSecondary, removeSecondary, setAbsoluteRotation, setJewelColor, setKeyPosition,
  setPrimarySize, setProfile, setProfileRow, setSecondaryValue, setStandardColor, setStepped,
  setSwitchMount } from './keyPropertyOperations'
import { MultiKeyPropertyEditor } from './MultiKeyPropertyEditor'
import { LegendEditor } from './LegendEditor'
import { Slider } from '../../../shared/ui/Slider'
import { EntityManager, MembershipSection } from '../entities/EntityManager'
import { discardNavigationBlur, INSPECTOR_SECTIONS, inspectorSectionIssues as sectionIssues,
  selectionContext, selectionSectionSummary } from './inspectorNavigation'
import type { InspectorTab, SelectionInspectorView } from './inspectorNavigation'
import { IssueMessage } from '../io/IssueList'
import { useTranslation } from 'react-i18next'
import '../../../shared/i18n/i18n'

const PROFILES: readonly (StandardKeycapProfile | 'JEWEL')[] = [
  'SA', 'DSA', 'DCS', 'OEM', 'CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK', 'JEWEL',
]
const MOUNTS: readonly (SwitchMount | undefined)[] = [undefined, 'mx', 'choc-v1', 'choc-v2', 'alps', 'other']

export interface KeyInspectorProps {
  readonly modalBlocked?: boolean
  readonly sessionNumber?: number
  readonly draftRevision?: number
  readonly lifecycleGroups?: LifecycleGroupActions
  readonly fontPreference?: LegendFontPreferenceControl
  readonly initialTab?: InspectorTab
  readonly layout: KeyboardLayout
  readonly selection: SelectionState
  readonly issues: readonly ValidationIssue[]
  readonly interactionActive: boolean
  readonly commit: (operation: KeyPropertyOperation) => PropertyTransactionStatus
  /** Shows an edit in progress (a slider being dragged) on the canvas; `undefined` stops it. */
  readonly preview?: (operation: KeyPropertyOperation | undefined) => void
  readonly commitBulk?: (operations: readonly KeyPropertyOperation[]) => PropertyTransactionStatus
  readonly commitDocument: (operation: DocumentOperation) => DocumentTransactionStatus
  readonly setSelection: (selection: SelectionState) => void
  /**
   * `sheet` is the phone detail sheet: the sheet supplies the heading, X/Y/W/H sit in the overview, and the
   * geometry screen keeps the rest of the shape as "Shape details". `panel` is the PC side panel.
   */
  readonly variant?: 'panel' | 'sheet'
  /** Controlled tab, for opening the inspector on a given tab from outside. */
  readonly tab?: InspectorTab
  readonly onTabChange?: (tab: InspectorTab) => void
}

function OptionalNumberField({ label, value, disabled, onCommit }: {
  label: string; value: number | undefined; disabled: boolean
  onCommit: (value: number) => PropertyTransactionStatus
}) {
  const display = value === undefined ? '' : formatInspectorNumber(value)
  return <DraftTextField key={`${label}:${display}:${disabled}`} label={label} formalDisplay={display}
    inputMode="decimal" disabled={disabled} parse={draft => {
      const parsed = parseFiniteDraft(draft)
      return parsed === undefined ? { ok: false, message: 'Enter a finite number or use Unset.' }
        : { ok: true, value: String(parsed) }
    }} commit={draft => onCommit(Number(draft))} />
}

function IssueList({ issues }: { issues: readonly ValidationIssue[] }) {
  if (issues.length === 0) return null
  return <ul className="inspector-issues">{issues.map((issue, index) => <li key={`${issue.code}:${issue.path}:${index}`}>
    <span aria-hidden="true">⚠</span> <IssueMessage issue={issue} compact /></li>)}</ul>
}

function PrimaryGeometryFields({ keyValue, unit, interactionActive, run }: {
  keyValue: Key; unit: KeyboardLayout['editor']['measurementUnit']; interactionActive: boolean
  run: (operation: KeyPropertyOperation) => PropertyTransactionStatus
}) {
  const { t } = useTranslation()
  const keyId = keyValue.id
  return <div className="inspector-field-grid">
    <NumericField label={t('inspector.fields.positionX')} valueU={keyValue.position.x} unit={unit} disabled={interactionActive}
      onCommit={value => run(setKeyPosition(keyId, 'x', value))} />
    <NumericField label={t('inspector.fields.positionY')} valueU={keyValue.position.y} unit={unit} disabled={interactionActive}
      onCommit={value => run(setKeyPosition(keyId, 'y', value))} />
    <NumericField label={t('inspector.fields.width')} valueU={keyValue.shape.primary.width} unit={unit} positive disabled={interactionActive}
      onCommit={value => run(setPrimarySize(keyId, 'width', value))} />
    <NumericField label={t('inspector.fields.height')} valueU={keyValue.shape.primary.height} unit={unit} positive disabled={interactionActive}
      onCommit={value => run(setPrimarySize(keyId, 'height', value))} />
  </div>
}

/** A slider from -180° to 180° in 1° steps, coloured from 0°, beside a field that also takes decimals. */
function RotationField({ keyId, rotation, disabled, run, preview }: {
  keyId: string; rotation: number; disabled: boolean
  run: (operation: KeyPropertyOperation) => PropertyTransactionStatus
  preview: (operation: KeyPropertyOperation | undefined) => void
}) {
  const { t } = useTranslation()
  const shown = signedDegrees(rotation)
  const label = t('inspector.fields.rotationAbsolute')
  return <div className="inspector-rotation-field">
    <div className="inspector-rotation-slider">
      <Slider label={label} min={-180} max={180} step={1} pageStep={15} value={shown} origin={0} disabled={disabled}
        valueText={value => `${formatInspectorNumber(value)}°`}
        onInput={value => preview(setAbsoluteRotation(keyId, value))} onCancel={() => preview(undefined)}
        onCommit={value => run(setAbsoluteRotation(keyId, value))} />
      <div className="inspector-slider-scale" aria-hidden="true"><span>-180°</span><span>0°</span><span>180°</span></div>
    </div>
    <NumberField label={label} value={shown} disabled={disabled} onCommit={value => run(setAbsoluteRotation(keyId, value))} />
  </div>
}

function SelectedKeyInspector({ keyValue, layout, issues, interactionActive, commit, preview = () => {}, view, compactGeometry = false }: {
  keyValue: Key; layout: KeyboardLayout; issues: readonly ValidationIssue[]; interactionActive: boolean
  commit: KeyInspectorProps['commit']
  preview?: NonNullable<KeyInspectorProps['preview']>
  view: SelectionInspectorView
  /** X/Y/W/H are already in the overview (phone sheet), so the geometry screen shows the rest. */
  compactGeometry?: boolean
}) {
  const { t } = useTranslation()
  const unit = layout.editor.measurementUnit
  const keyId = keyValue.id
  const run = (operation: KeyPropertyOperation) => commit(operation)
  const secondary = keyValue.shape.secondary
  return <div className="key-inspector-content">
    {view === 'geometry' && <section><h3>{t(compactGeometry ? 'inspector.selection.shapeDetails' : 'inspector.selection.sections.geometry')}</h3>
    {!compactGeometry && <PrimaryGeometryFields keyValue={keyValue} unit={unit} interactionActive={interactionActive} run={run} />}
    <div className={compactGeometry ? 'inspector-subsection inspector-subsection-first' : 'inspector-subsection'}><div className="inspector-subsection-heading"><h4>{t('inspector.fields.secondary')}</h4>{secondary
      ? <button type="button" disabled={interactionActive} onClick={() => run(removeSecondary(keyId))}>{t('inspector.fields.removeSecondary')}</button>
      : <button type="button" disabled={interactionActive} onClick={() => run(addSecondary(keyId))}>{t('inspector.fields.addSecondary')}</button>}</div>
      {secondary && <div className="inspector-field-grid">
        <NumericField label={t('inspector.fields.offsetX')} valueU={secondary.offsetX} unit={unit} disabled={interactionActive}
          onCommit={value => run(setSecondaryValue(keyId, 'offsetX', value))} />
        <NumericField label={t('inspector.fields.offsetY')} valueU={secondary.offsetY} unit={unit} disabled={interactionActive}
          onCommit={value => run(setSecondaryValue(keyId, 'offsetY', value))} />
        <NumericField label={t('inspector.fields.secondaryWidth')} valueU={secondary.width} unit={unit} positive disabled={interactionActive}
          onCommit={value => run(setSecondaryValue(keyId, 'width', value))} />
        <NumericField label={t('inspector.fields.secondaryHeight')} valueU={secondary.height} unit={unit} positive disabled={interactionActive}
          onCommit={value => run(setSecondaryValue(keyId, 'height', value))} />
      </div>}
    </div>
    <label className="inspector-checkbox"><input type="checkbox" checked={keyValue.shape.stepped}
      disabled={interactionActive} onChange={event => run(setStepped(keyId, event.target.checked))} /> {t('inspector.fields.stepped')}</label>
    <IssueList issues={sectionIssues(issues, 'geometry')} /></section>}
    {view === 'rotation' && <section><h3>{t('inspector.fields.rotation')}</h3>
      <RotationField keyId={keyId} rotation={keyValue.rotation} disabled={interactionActive} run={run} preview={preview} />
      <span className="inspector-unit-note">{t('inspector.fields.rotationHelp')}</span>
      <IssueList issues={sectionIssues(issues, 'rotation')} /></section>}
    {view === 'style' && <section><h3>{t('inspector.fields.style')}</h3><label className="inspector-field"><span>{t('inspector.fields.profile')}</span><select aria-label={t('inspector.fields.profile')}
      value={keyValue.keycapStyle.profile} disabled={interactionActive}
      onChange={event => run(setProfile(keyId, event.target.value as StandardKeycapProfile | 'JEWEL'))}>
      {PROFILES.map(profile => <option key={profile}>{profile}</option>)}</select></label>
      <div className="inspector-row-control"><OptionalNumberField label={t('inspector.fields.profileRow')} value={keyValue.keycapStyle.profileRow}
        disabled={interactionActive} onCommit={value => run(setProfileRow(keyId, value))} />
        <button type="button" disabled={interactionActive || keyValue.keycapStyle.profileRow === undefined}
          onClick={() => run(setProfileRow(keyId, undefined))}>{t('common.states.unset')}</button>
        {keyValue.keycapStyle.profileRow === undefined && <span className="inspector-unset">{t('common.states.unset')}</span>}</div>
      {keyValue.keycapStyle.profile === 'JEWEL' ? <>
        <ColorField label={t('inspector.fields.baseColor')} value={keyValue.keycapStyle.baseColor} disabled={interactionActive}
          commit={value => run(setJewelColor(keyId, 'baseColor', value))} />
        <ColorField label={t('inspector.fields.stoneColor')} value={keyValue.keycapStyle.stoneColor} disabled={interactionActive}
          commit={value => run(setJewelColor(keyId, 'stoneColor', value))} />
      </> : <ColorField label={t('inspector.fields.color')} value={keyValue.keycapStyle.color} disabled={interactionActive}
        commit={value => run(setStandardColor(keyId, value))} />}
      <IssueList issues={sectionIssues(issues, 'style')} /></section>}
    {view === 'legend' && <LegendEditor keyValue={keyValue} issues={sectionIssues(issues, 'legend')} disabled={interactionActive} commit={commit} preview={preview} />}
    {view === 'switch' && <section><h3>{t('inspector.fields.switch')}</h3><label className="inspector-field"><span>{t('inspector.fields.switchMount')}</span>
      <select aria-label={t('inspector.fields.switchMount')} value={keyValue.switchMount ?? ''} disabled={interactionActive}
        onChange={event => run(setSwitchMount(keyId, (event.target.value || undefined) as SwitchMount | undefined))}>
        {MOUNTS.map(value => <option key={value ?? 'unset'} value={value ?? ''}>{value === undefined ? t('inspector.fields.unspecified')
          : value === 'mx' ? 'MX' : value === 'choc-v1' ? 'Choc v1' : value === 'choc-v2' ? 'Choc v2' : value === 'alps' ? 'ALPS' : t('inspector.fields.other')}</option>)}</select></label>
      <IssueList issues={sectionIssues(issues, 'switch')} /></section>}
  </div>
}

export function SelectionInspectorContent({ layout, selection, issues, interactionActive, commit, preview, commitDocument, commitBulk,
  view, navigate, variant = 'panel' }: KeyInspectorProps & { view: SelectionInspectorView; navigate: (view: SelectionInspectorView) => void }) {
  const sheet = variant === 'sheet'
  const { t } = useTranslation()
  const count = selection.selectedKeyIds.length
  const key = count === 1 ? layout.keys.find(item => item.id === selection.selectedKeyIds[0]) : undefined
  const selected = new Set(selection.selectedKeyIds)
  const keyIssues = issues.filter(issue => issue.severity === 'warning' && issue.entityId !== undefined && selected.has(issue.entityId)
    && issue.path.startsWith('keys['))
  const summaryLabels = {
    mixed: t('common.states.mixed'), unset: t('common.states.unset'), notApplicable: t('common.states.notApplicable'),
    unnamed: t('common.states.unnamed'), none: t('common.states.none'), missingGroup: t('entities.missingGroupSummary'),
    width: t('inspector.selection.summaries.width'), height: t('inspector.selection.summaries.height'), profile: t('inspector.selection.summaries.profile'),
    color: t('inspector.selection.summaries.color'), baseColor: t('inspector.selection.summaries.baseColor'), stoneColor: t('inspector.selection.summaries.stoneColor'),
    switchMount: t('inspector.selection.summaries.switchMount'), defaultSize: t('inspector.selection.summaries.defaultSize'), defaultColor: t('inspector.selection.summaries.defaultColor'),
    unspecified: t('inspector.fields.unspecified'), other: t('inspector.fields.other'),
    tagCount: (group: string, tagCount: number) => t('inspector.selection.summaries.tagCount', { group, count: tagCount }),
    positionCount: (positionCount: number) => t('inspector.selection.summaries.positionCount', { count: positionCount }),
  }
  if (count === 0 || (count === 1 && !key)) return <p className="inspector-empty">{t('inspector.selection.empty')}</p>
  return <>
    {view === 'overview' ? <section className="selection-overview">
      {!sheet && <h3>{t('inspector.selection.title')}</h3>}
      {sheet && key ? <section className="inspector-geometry-box" aria-labelledby={`${key.id}-geometry-heading`}>
        <h3 id={`${key.id}-geometry-heading`}>{t('inspector.selection.sections.geometry')}</h3>
        <PrimaryGeometryFields keyValue={key} unit={layout.editor.measurementUnit} interactionActive={interactionActive}
          run={operation => commit(operation)} />
      </section>
        : key ? <div className="selection-key-summary"><strong>{t('inspector.selection.key')}</strong><span>{key.id}</span></div>
        : <p className="inspector-selection-summary">{t('inspector.selection.selectedCount', { count })}</p>}
      <div className="selection-overview-rows">{(key ? INSPECTOR_SECTIONS : ['geometry', 'style', 'switch', 'legend', 'membership'] as const).map(section => {
        const warnings = sectionIssues(keyIssues, section).length
        const label = sheet && key && section === 'geometry' ? t('inspector.selection.shapeDetails') : t(`inspector.selection.sections.${section}`)
        return <button type="button" className="selection-overview-row" key={section} data-inspector-navigation
          onClick={() => navigate(section)} aria-label={t('inspector.selection.open', { section: label })}>
          <strong>{label}</strong><span className="selection-row-summary">{selectionSectionSummary(layout, selection, section, summaryLabels)}</span>
          {warnings > 0 && <small className="selection-row-warning" aria-label={`${label}: ${t('common.warningCount', { count: warnings })}`}>⚠ {warnings}</small>}
          <span aria-hidden="true">›</span></button>
      })}</div>
      {keyIssues.length > 0 && <p className="selection-warning-total">⚠ {t('inspector.selection.warningTotal', { count: t('common.warningCount', { count: keyIssues.length }) })}</p>}
    </section> : <>
      <div className="inspector-detail-heading"><button type="button" data-inspector-navigation
        aria-label={t('inspector.selection.back')} onClick={() => navigate('overview')}>‹ {key ? t('inspector.selection.key') : t('inspector.selection.title')}</button></div>
      {view === 'membership' ? <MembershipSection layout={layout} selection={selection} disabled={interactionActive} commit={commitDocument} />
        : !key && view !== 'rotation' ? <><MultiKeyPropertyEditor keys={layout.keys.filter(item => selected.has(item.id))}
          view={view} unit={layout.editor.measurementUnit} disabled={interactionActive} commit={commitBulk} />
          <IssueList issues={sectionIssues(keyIssues, view)} /></>
        : key && <SelectedKeyInspector keyValue={key} layout={layout} issues={keyIssues} view={view}
          interactionActive={interactionActive} commit={commit} preview={preview} compactGeometry={sheet} />}
    </>}
  </>
}

function SelectionInspectorPanel(props: KeyInspectorProps) {
  const [view, navigate] = useState<SelectionInspectorView>('overview')
  return <SelectionInspectorContent key={props.draftRevision} {...props} view={view} navigate={navigate} />
}

export function KeyInspector(props: KeyInspectorProps) {
  const { t } = useTranslation()
  const { layout, selection, issues, interactionActive, commitDocument, setSelection } = props
  const [ownTab, setOwnTab] = useState<InspectorTab>(props.initialTab ?? 'selection')
  const tab = props.tab ?? ownTab
  const [draftContext, setDraftContext] = useState({ tab, value: 0 })
  // A tab change from outside starts a new draft context, as a click on the tab does.
  if (draftContext.tab !== tab) setDraftContext({ tab, value: draftContext.value + 1 })
  const navigating = useRef(false)
  const id = useId()
  const sheet = props.variant === 'sheet'
  const switchTab = (next: InspectorTab) => {
    if (next === tab) return
    if (props.onTabChange) props.onTabChange(next)
    else setOwnTab(next)
  }
  return <aside inert={props.modalBlocked} className={sheet ? 'key-inspector key-inspector-sheet' : 'key-inspector'} aria-label={t('inspector.title')}>
    {sheet ? interactionActive && <p className="inspector-locked">{t('inspector.gestureActive')}</p>
      : <div className="key-inspector-header">
        <span>{t('inspector.title')}</span>{interactionActive && <span className="inspector-locked">{t('inspector.gestureActive')}</span>}</div>}
    <div onPointerDownCapture={event => {
      if (event.target instanceof Element && event.target.closest('[data-inspector-navigation]')) navigating.current = true
    }} onPointerUpCapture={() => { queueMicrotask(() => { navigating.current = false }) }}
      onPointerCancelCapture={() => { navigating.current = false }}
      onBlurCapture={event => {
        const preserveDraftTarget = event.relatedTarget instanceof Element
          && !!event.relatedTarget.closest('[data-display-preference-intent], [data-inspector-draft-preserve]')
        if (preserveDraftTarget) { event.stopPropagation(); return }
        const target = event.relatedTarget instanceof Element && !!event.relatedTarget.closest('[data-inspector-navigation]')
        if (discardNavigationBlur(navigating.current, target)) event.stopPropagation()
      }}>
    <div className="inspector-tabs" role="tablist" aria-label={t('inspector.target')}>{(['selection', 'entities', 'settings'] as const).map(item =>
      <button type="button" role="tab" data-inspector-navigation key={item} id={`${id}-${item}-tab`}
        aria-controls={`${id}-${item}-panel`} aria-selected={tab === item} tabIndex={tab === item ? 0 : -1}
        aria-label={item === 'entities' ? String(t(`inspector.tabs.${item}`)).replace('\n', '') : undefined}
        onClick={() => switchTab(item)} onKeyDown={event => {
          if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
            event.preventDefault()
            const tabs = ['selection', 'entities', 'settings'] as const
            const next = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[2]
              : tabs[(tabs.indexOf(item) + (event.key === 'ArrowRight' ? 1 : 2)) % tabs.length]
            switchTab(next)
            const button = event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`#${CSS.escape(id + '-' + next + '-tab')}`)
            button?.focus()
          }
        }}>{sheet ? String(t(`inspector.tabs.${item}`)).replace('\n', '') : t(`inspector.tabs.${item}`)}</button>)}</div>
    <div className="key-inspector-content" role="tabpanel" id={`${id}-selection-panel`} aria-labelledby={`${id}-selection-tab`} hidden={tab !== 'selection'}>
      {tab === 'selection' && <SelectionInspectorPanel key={selectionContext(selection) + ':' + (props.sessionNumber ?? 0)} {...props} />}
    </div>
    <div className="key-inspector-content" role="tabpanel" id={`${id}-entities-panel`} aria-labelledby={`${id}-entities-tab`} hidden={tab !== 'entities'}>
      <EntityManager key={props.sessionNumber} layout={layout} selection={selection} issues={issues} disabled={interactionActive} active={tab === 'entities'}
        draftContext={draftContext.value + (props.draftRevision ?? 0)} lifecycleGroups={props.lifecycleGroups} commit={commitDocument} setSelection={setSelection} />
    </div>
    <div className="key-inspector-content" role="tabpanel" id={id + '-settings-panel'} aria-labelledby={id + '-settings-tab'} hidden={tab !== 'settings'}>
      {tab === 'settings' && <EditorSettingsPanel key={props.draftRevision} layout={layout} disabled={interactionActive} commit={commitDocument} fontPreference={props.fontPreference} />}
    </div>
    </div>
  </aside>
}
