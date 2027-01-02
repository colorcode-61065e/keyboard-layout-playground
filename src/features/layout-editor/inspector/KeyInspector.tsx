import type { LifecycleGroupActions } from '../lifecycle/useKeyLifecycle'
import { useId, useRef, useState } from 'react'
import type { DocumentOperation, DocumentTransactionStatus } from '../../../core/editor/documentTransaction'
import type { KeyPropertyOperation, PropertyTransactionStatus } from '../../../core/editor/propertyTransaction'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { Key, KeyboardLayout, PartKind, StandardKeycapProfile } from '../../../core/model/layout'
import { ColorField } from './ColorField'
import type { ValidationIssue } from '../../../core/validation/layout'
import { NumericField } from './DraftFields'
import { IssueList } from './InspectorIssueList'
import { PartInspector } from './PartInspector'
import { RotationField } from './RotationField'
import { itemIdsText } from '../../../shared/i18n/itemCount'
import { EditorSettingsPanel } from '../settings/EditorSettingsPanel'
import type { LegendFontPreferenceControl } from '../../../shared/legend-fonts/registry'

import { addSecondary, removeSecondary, setAbsoluteRotation, setJewelColor, setKeyPosition,
  setPrimarySize, setProfile, setProfileRow, setSecondaryValue, setStandardColor, setStepped,
  setSwitchMount } from './keyPropertyOperations'
import { MultiKeyPropertyEditor } from './MultiKeyPropertyEditor'
import { LegendEditor } from './LegendEditor'

import { ChoiceGroup } from '../../../shared/ui/ChoiceGroup'
import { switchMountChoices, UNSET } from './choiceOptions'
import { profileRowLimit } from '../../../core/validation/layout'
import { EntityManager, MembershipSection } from '../entities/EntityManager'
import { discardNavigationBlur, INSPECTOR_SECTIONS, inspectorSectionIssues as sectionIssues,
  selectionContext, selectionSectionSummary } from './inspectorNavigation'
import type { SettingsSection } from '../settings/settingsNavigation'
import type { InspectorSection, InspectorTab } from './inspectorNavigation'
import { InspectorAccordion } from './InspectorAccordion'
import './inspectorFields.css'

import { useTranslation } from 'react-i18next'
import { StudioIcon } from '../../../shared/ui/StudioIcon'
import '../../../shared/i18n/i18n'

const PROFILES: readonly (StandardKeycapProfile | 'JEWEL')[] = [
  'SA', 'DSA', 'DCS', 'OEM', 'CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK', 'JEWEL',
]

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
  /** Shows an edit in progress (a slider being dragged) on the canvas, for one Key or several; `undefined` stops it. */
  readonly preview?: (operations: KeyPropertyOperation | readonly KeyPropertyOperation[] | undefined) => void
  readonly commitBulk?: (operations: readonly KeyPropertyOperation[]) => PropertyTransactionStatus
  readonly commitDocument: (operation: DocumentOperation) => DocumentTransactionStatus
  /** Shows a setting being dragged (the group opacity) on the canvas; `undefined` stops it. */
  readonly previewDocument?: (operation: DocumentOperation | undefined) => void
  readonly setSelection: (selection: SelectionState) => void
  /**
   * `sheet` is the phone detail sheet: the sheet supplies the heading, X/Y/W/H sit in the overview, and the
   * geometry screen keeps the rest of the shape as "Shape details". `card` is the PC detail card, built the same
   * way, with the empty state centred under a pointer icon. `panel` is the older side panel.
   */
  readonly variant?: 'panel' | 'sheet' | 'card'
  /** Controlled tab, for opening the inspector on a given tab from outside. */
  readonly tab?: InspectorTab
  readonly onTabChange?: (tab: InspectorTab) => void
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

/**
 * The profile row as a segment: Unset, then 1 to the profile's last row (4 for SA and OEM, 5 for DCS). A
 * profile without rows leaves it off, unless a row is stored, which can still be unset. A stored row off
 * those choices (an import) is shown as it is, with nothing chosen, until one is.
 */
function ProfileRowField({ keyId, profile, row, disabled, run }: {
  keyId: string; profile: string; row: number | undefined; disabled: boolean
  run: (operation: KeyPropertyOperation) => PropertyTransactionStatus
}) {
  const { t } = useTranslation()
  const limit = profileRowLimit(profile)
  const rows = Array.from({ length: limit ?? 4 }, (_, index) => String(index + 1))
  const value = row === undefined ? UNSET : rows.includes(String(row)) ? String(row) : undefined
  return <div className="inspector-choice-field">
    <ChoiceGroup variant="segment" label={t('inspector.fields.profileRow')} value={value}
      options={[{ value: UNSET, label: t('common.states.unset') }, ...rows.map(item => ({ value: item, label: item }))]}
      disabled={disabled || (limit === undefined && row === undefined)}
      onChange={next => run(setProfileRow(keyId, next === UNSET ? undefined : Number(next)))} />
    {value === undefined && <small className="inspector-unit-note">{t('inspector.legend.customValue', { value: row })}</small>}
    {limit === undefined && <small className="inspector-unit-note">{t('inspector.fields.profileRowUnused')}</small>}
  </div>
}


function SelectedKeyInspector({ keyValue, layout, issues, interactionActive, commit, preview = () => {}, section }: {
  keyValue: Key; layout: KeyboardLayout; issues: readonly ValidationIssue[]; interactionActive: boolean
  commit: KeyInspectorProps['commit']
  preview?: NonNullable<KeyInspectorProps['preview']>
  section: InspectorSection
}) {
  const { t } = useTranslation()
  const unit = layout.editor.measurementUnit
  const keyId = keyValue.id
  const run = (operation: KeyPropertyOperation) => commit(operation)
  const secondary = keyValue.shape.secondary
  // Shape and position: X/Y/W/H, then the secondary shape, then stepped, then the section's issues.
  if (section === 'geometry') return <section className="inspector-section inspector-geometry-section">
    <div className="inspector-geometry-box"><PrimaryGeometryFields keyValue={keyValue} unit={unit} interactionActive={interactionActive} run={run} /></div>
    <div className="inspector-subsection inspector-subsection-first"><div className="inspector-subsection-heading"><h4>{t('inspector.fields.secondary')}</h4>{secondary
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
    <IssueList issues={sectionIssues(issues, 'geometry')} /></section>
  if (section === 'rotation') return <section className="inspector-section">
    <RotationField rotation={keyValue.rotation} disabled={interactionActive} commit={value => run(setAbsoluteRotation(keyId, value))}
      preview={value => preview(value === undefined ? undefined : setAbsoluteRotation(keyId, value))} />
    <span className="inspector-unit-note">{t('inspector.fields.rotationHelp')}</span>
    <IssueList issues={sectionIssues(issues, 'rotation')} /></section>
  if (section === 'style') return <section className="inspector-section"><label className="inspector-field"><span>{t('inspector.fields.profile')}</span><select aria-label={t('inspector.fields.profile')}
    value={keyValue.keycapStyle.profile} disabled={interactionActive}
    onChange={event => run(setProfile(keyId, event.target.value as StandardKeycapProfile | 'JEWEL'))}>
    {PROFILES.map(profile => <option key={profile}>{profile}</option>)}</select></label>
    <ProfileRowField keyId={keyId} profile={keyValue.keycapStyle.profile} row={keyValue.keycapStyle.profileRow}
      disabled={interactionActive} run={run} />
    {keyValue.keycapStyle.profile === 'JEWEL' ? <>
      <ColorField label={t('inspector.fields.baseColor')} value={keyValue.keycapStyle.baseColor} disabled={interactionActive}
        commit={value => run(setJewelColor(keyId, 'baseColor', value))} />
      <ColorField label={t('inspector.fields.stoneColor')} value={keyValue.keycapStyle.stoneColor} disabled={interactionActive}
        commit={value => run(setJewelColor(keyId, 'stoneColor', value))} />
    </> : <ColorField label={t('inspector.fields.color')} value={keyValue.keycapStyle.color} disabled={interactionActive}
      commit={value => run(setStandardColor(keyId, value))} />}
    <IssueList issues={sectionIssues(issues, 'style')} /></section>
  if (section === 'legend') return <LegendEditor keyValue={keyValue} issues={sectionIssues(issues, 'legend')} disabled={interactionActive} commit={commit} preview={preview} />
  return <section className="inspector-section">
    <ChoiceGroup variant="grid" columns={3} label={t('inspector.fields.switchMount')} value={keyValue.switchMount ?? UNSET}
      options={switchMountChoices(t)} disabled={interactionActive}
      onChange={value => run(setSwitchMount(keyId, value === UNSET ? undefined : value))} />
    <IssueList issues={sectionIssues(issues, 'switch')} /></section>
}

/** The sections of a multi-key selection; rotation has no shared value. */
const MULTI_SECTIONS: readonly InspectorSection[] = ['geometry', 'style', 'switch', 'legend', 'membership']
/** What parts of one kind have. Turning a knob changes nothing that is seen, so several are not turned together. */
const PART_SECTIONS: Readonly<Record<PartKind, (one: boolean) => readonly InspectorSection[]>> = {
  encoder: one => one ? ['geometry', 'rotation', 'style', 'membership'] : ['geometry', 'style', 'membership'],
  trackball: () => ['geometry', 'rotation', 'style', 'membership'],
  board: () => ['geometry', 'rotation', 'membership'],
}
/** What keys and parts, and parts of different kinds, have in common. */
const MIXED_SECTIONS: readonly InspectorSection[] = ['membership']

/**
 * The selected keys' sections, opening in place one at a time. `open` is the open section (none: undefined);
 * the inspector holds it, so it stays open while another key is selected.
 */
export function SelectionInspectorContent({ layout, selection, issues, interactionActive, commit, preview, commitDocument, previewDocument = () => {}, commitBulk,
  open, onOpenChange, variant = 'panel' }: KeyInspectorProps & { open: InspectorSection | undefined; onOpenChange: (open: InspectorSection | undefined) => void }) {
  const sheet = variant !== 'panel'
  const { t } = useTranslation()
  const count = selection.selectedKeyIds.length
  const key = count === 1 ? layout.keys.find(item => item.id === selection.selectedKeyIds[0]) : undefined
  const selected = new Set(selection.selectedKeyIds)
  const parts = layout.parts.filter(item => selected.has(item.id))
  const keyIssues = issues.filter(issue => issue.severity === 'warning' && issue.entityId !== undefined && selected.has(issue.entityId)
    && (issue.path.startsWith('keys[') || issue.path.startsWith('parts[')))
  const summaryLabels = {
    mixed: t('common.states.mixed'), unset: t('common.states.unset'), notApplicable: t('common.states.notApplicable'),
    unnamed: t('common.states.unnamed'), none: t('common.states.none'), missingGroup: t('entities.missingGroupSummary'),
    width: t('inspector.selection.summaries.width'), height: t('inspector.selection.summaries.height'), profile: t('inspector.selection.summaries.profile'),
    color: t('inspector.selection.summaries.color'), baseColor: t('inspector.selection.summaries.baseColor'), stoneColor: t('inspector.selection.summaries.stoneColor'),
    switchMount: t('inspector.selection.summaries.switchMount'), defaultSize: t('inspector.selection.summaries.defaultSize'), defaultColor: t('inspector.selection.summaries.defaultColor'),
    unspecified: t('inspector.fields.unspecified'), other: t('inspector.fields.other'),
    tagCount: (group: string, tagCount: number) => t('inspector.selection.summaries.tagCount', { group, count: tagCount }),
    push: t('inspector.parts.push'),
    positionCount: (positionCount: number) => t('inspector.selection.summaries.positionCount', { count: positionCount }),
  }
  if (count === 0 || (count === 1 && !key && parts.length === 0)) return variant === 'card'
    ? <div className="inspector-empty-state"><span className="inspector-empty-icon"><StudioIcon name="pointer" /></span>
      <p className="inspector-empty">{t('inspector.selection.empty')}</p></div>
    : <p className="inspector-empty">{t('inspector.selection.empty')}</p>
  const keys = layout.keys.filter(item => selected.has(item.id))
  const content = (section: InspectorSection) => section === 'membership'
    ? <MembershipSection layout={layout} selection={selection} disabled={interactionActive} commit={commitDocument} />
    : parts.length > 0 ? section === 'geometry' || section === 'rotation' || section === 'style'
      ? <PartInspector parts={parts} layout={layout} section={section} issues={keyIssues} disabled={interactionActive}
        commit={commitDocument} preview={previewDocument} /> : null
    : key ? <SelectedKeyInspector keyValue={key} layout={layout} issues={keyIssues} section={section}
      interactionActive={interactionActive} commit={commit} preview={preview} />
      : section === 'rotation' ? null : <><MultiKeyPropertyEditor keys={keys}
        view={section} unit={layout.editor.measurementUnit} disabled={interactionActive} commit={commitBulk} preview={preview} />
        <IssueList issues={sectionIssues(keyIssues, section)} /></>
  const sections = key ? INSPECTOR_SECTIONS : parts.length === 0 ? MULTI_SECTIONS
    : keys.length > 0 || parts.some(part => part.kind !== parts[0].kind) ? MIXED_SECTIONS : PART_SECTIONS[parts[0].kind](parts.length === 1)
  return <section className="selection-overview">
    {!sheet && <h3>{t('inspector.selection.title')}</h3>}
    {!sheet && count === 1 && <div className="selection-key-summary"><strong>{t(key ? 'inspector.selection.key' : `inspector.parts.${parts[0].kind}`)}</strong><span>{(key ?? parts[0]).id}</span></div>}
    {/* The sheet and the card show the count in their heading's chip. */}
    {count > 1 && !sheet && <p className="inspector-selection-summary">{parts.length === 0 ? t('inspector.selection.selectedCount', { count })
      : t('inspector.parts.selected', { items: itemIdsText(t, layout, selection.selectedKeyIds) })}</p>}

    <InspectorAccordion open={open} onOpenChange={onOpenChange} items={sections.map(section => {
      const warnings = sectionIssues(keyIssues, section).length
      const label = t(`inspector.selection.sections.${section}`)
      return {
        id: section, label, summary: selectionSectionSummary(layout, selection, section, summaryLabels),
        warnings: warnings > 0 ? <small className="selection-row-warning" aria-label={`${label}: ${t('common.warningCount', { count: warnings })}`}>⚠ {warnings}</small> : undefined,
        content: () => content(section),
      }
    })} />
    {keyIssues.length > 0 && <p className="selection-warning-total">⚠ {t('inspector.selection.warningTotal', { count: t('common.warningCount', { count: keyIssues.length }) })}</p>}
  </section>
}

export function KeyInspector(props: KeyInspectorProps) {
  const { t } = useTranslation()
  const { layout, selection, issues, interactionActive, commitDocument, setSelection } = props
  const [ownTab, setOwnTab] = useState<InspectorTab>(props.initialTab ?? 'selection')
  // The open sections stay open across selections. The first key selected opens with its shape and position.
  const [selectionOpen, setSelectionOpen] = useState<InspectorSection | undefined>('geometry')
  const [settingsOpen, setSettingsOpen] = useState<SettingsSection | undefined>(undefined)
  const tab = props.tab ?? ownTab
  const [draftContext, setDraftContext] = useState({ tab, value: 0 })
  // A tab change from outside starts a new draft context, as a click on the tab does.
  if (draftContext.tab !== tab) setDraftContext({ tab, value: draftContext.value + 1 })
  const navigating = useRef(false)
  const id = useId()
  const sheet = props.variant === 'sheet' || props.variant === 'card'
  const switchTab = (next: InspectorTab) => {
    if (next === tab) return
    if (props.onTabChange) props.onTabChange(next)
    else setOwnTab(next)
  }
  /** In one line: the panel breaks the longer names at a line break, or at a space. */
  const tabName = (item: InspectorTab) => String(t(`inspector.tabs.${item}`)).replace('\n', '')
  const className = props.variant === 'card' ? 'key-inspector key-inspector-sheet key-inspector-card'
    : sheet ? 'key-inspector key-inspector-sheet' : 'key-inspector'
  return <aside inert={props.modalBlocked} className={className} aria-label={t('inspector.title')}>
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
        aria-label={tabName(item)}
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
        }}>{sheet ? tabName(item) : t(`inspector.tabs.${item}`)}</button>)}</div>
    <div className="key-inspector-content" role="tabpanel" id={`${id}-selection-panel`} aria-labelledby={`${id}-selection-tab`} hidden={tab !== 'selection'}>
      {tab === 'selection' && <SelectionInspectorContent key={selectionContext(selection) + ':' + (props.sessionNumber ?? 0) + ':' + (props.draftRevision ?? 0)}
        {...props} open={selectionOpen} onOpenChange={setSelectionOpen} />}
    </div>
    <div className="key-inspector-content" role="tabpanel" id={`${id}-entities-panel`} aria-labelledby={`${id}-entities-tab`} hidden={tab !== 'entities'}>
      <EntityManager key={props.sessionNumber} layout={layout} selection={selection} issues={issues} disabled={interactionActive} active={tab === 'entities'}
        draftContext={draftContext.value + (props.draftRevision ?? 0)} lifecycleGroups={props.lifecycleGroups} commit={commitDocument} setSelection={setSelection} />
    </div>
    <div className="key-inspector-content" role="tabpanel" id={id + '-settings-panel'} aria-labelledby={id + '-settings-tab'} hidden={tab !== 'settings'}>
      {tab === 'settings' && <EditorSettingsPanel key={props.draftRevision} open={settingsOpen} onOpenChange={setSettingsOpen}
        layout={layout} disabled={interactionActive} commit={commitDocument}
        preview={props.previewDocument} fontPreference={props.fontPreference} />}
    </div>
    </div>
  </aside>
}
