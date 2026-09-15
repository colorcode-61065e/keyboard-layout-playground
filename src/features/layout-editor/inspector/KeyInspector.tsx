import { useId, useRef, useState } from 'react'
import type { DocumentOperation, DocumentTransactionStatus } from '../../../core/editor/documentTransaction'
import type { KeyPropertyOperation, PropertyTransactionStatus } from '../../../core/editor/propertyTransaction'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { Key, KeyboardLayout, StandardKeycapProfile, SwitchMount } from '../../../core/model/layout'
import { isCanonicalColor } from '../../../core/validation/layout'
import type { ValidationIssue } from '../../../core/validation/layout'
import { acceptDraft, cancelDraft, createFieldDraft, draftIntent, failDraft, typeInDraft } from './draft'
import { formatInspectorNumber, formatMeasurement, parseFiniteDraft, parseMeasurement } from './measurement'
import { addSecondary, removeSecondary, setAbsoluteRotation, setJewelColor, setKeyPosition,
  setPrimarySize, setProfile, setProfileRow, setSecondaryValue, setStandardColor, setStepped,
  setSwitchMount } from './keyPropertyOperations'
import { LegendEditor } from './LegendEditor'
import { EntityManager, MembershipSection } from '../entities/EntityManager'
import { discardNavigationBlur, INSPECTOR_SECTIONS, inspectorSectionIssues as sectionIssues,
  selectionContext, selectionSectionSummary } from './inspectorNavigation'
import type { InspectorTab, SelectionInspectorView } from './inspectorNavigation'

const PROFILES: readonly (StandardKeycapProfile | 'JEWEL')[] = [
  'SA', 'DSA', 'DCS', 'OEM', 'CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK', 'JEWEL',
]
const MOUNTS: readonly [string, SwitchMount | undefined][] = [
  ['Unspecified', undefined], ['MX', 'mx'], ['Choc v1', 'choc-v1'], ['Choc v2', 'choc-v2'],
  ['ALPS', 'alps'], ['Other', 'other'],
]

export interface KeyInspectorProps {
  readonly layout: KeyboardLayout
  readonly selection: SelectionState
  readonly issues: readonly ValidationIssue[]
  readonly interactionActive: boolean
  readonly commit: (operation: KeyPropertyOperation) => PropertyTransactionStatus
  readonly commitDocument: (operation: DocumentOperation) => DocumentTransactionStatus
  readonly setSelection: (selection: SelectionState) => void
}

type TextCommit = (value: string) => PropertyTransactionStatus

function DraftTextField({ label, formalDisplay, disabled, inputMode, parse, commit }: {
  label: string
  formalDisplay: string
  disabled: boolean
  inputMode?: 'decimal' | 'text'
  parse?: (value: string) => { ok: true; value: string } | { ok: false; message: string }
  commit: TextCommit
}) {
  const [state, setState] = useState(() => createFieldDraft(formalDisplay))
  const attempt = () => {
    if (draftIntent(state, 'blur') !== 'commit' || disabled) return
    const parsed = parse?.(state.value) ?? { ok: true as const, value: state.value }
    if (!parsed.ok) { setState(failDraft(state, parsed.message)); return }
    const status = commit(parsed.value)
    if (status === 'rejected') setState(failDraft(state, 'This value cannot be committed.'))
    else setState(status === 'noop' ? createFieldDraft(formalDisplay) : acceptDraft(state))
  }
  const keyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && draftIntent(state, 'enter') === 'commit') { event.preventDefault(); attempt() }
    else if (event.key === 'Escape' && draftIntent(state, 'escape') === 'discard') { event.preventDefault(); setState(cancelDraft(state)) }
  }
  return <label className="inspector-field"><span>{label}</span><input aria-label={label}
    inputMode={inputMode} value={state.value} disabled={disabled} aria-invalid={!!state.error || undefined}
    onChange={event => setState(typeInDraft(state, event.target.value))} onBlur={attempt} onKeyDown={keyDown} />
    {state.error && <small className="inspector-field-error">{state.error}</small>}</label>
}

function NumericField({ label, valueU, unit, positive = false, disabled, onCommit }: {
  label: string; valueU: number; unit: 'u' | 'mm'; positive?: boolean; disabled: boolean
  onCommit: (valueU: number) => PropertyTransactionStatus
}) {
  const display = formatMeasurement(valueU, unit)
  return <DraftTextField key={`${label}:${display}:${disabled}`} label={`${label} (${unit})`} formalDisplay={display}
    inputMode="decimal" disabled={disabled} parse={draft => {
      const result = parseMeasurement(draft, unit)
      if (!result.ok) return result
      if (positive && result.valueU <= 0) return { ok: false, message: 'Use a value greater than 0.' }
      return { ok: true, value: String(result.valueU) }
    }} commit={value => onCommit(Number(value))} />
}

function NumberField({ label, value, disabled, onCommit }: {
  label: string; value: number; disabled: boolean; onCommit: (value: number) => PropertyTransactionStatus
}) {
  const display = formatInspectorNumber(value)
  return <DraftTextField key={`${label}:${display}:${disabled}`} label={label} formalDisplay={display}
    inputMode="decimal" disabled={disabled} parse={draft => {
      const parsed = parseFiniteDraft(draft)
      return parsed === undefined ? { ok: false, message: 'Enter a finite number.' } : { ok: true, value: String(parsed) }
    }} commit={draft => onCommit(Number(draft))} />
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

function ColorField({ label, value, disabled, commit }: {
  label: string; value: string; disabled: boolean; commit: TextCommit
}) {
  return <div className="inspector-color-field">
    <DraftTextField key={`${label}:${value}:${disabled}`} label={label} formalDisplay={value} disabled={disabled} commit={commit} />
    {isCanonicalColor(value) && <input className="inspector-color-picker" type="color" aria-label={`${label} picker`}
      value={value.toLowerCase()} disabled={disabled} onChange={event => commit(event.target.value.toUpperCase())} />}
  </div>
}

function IssueList({ issues }: { issues: readonly ValidationIssue[] }) {
  if (issues.length === 0) return null
  return <ul className="inspector-issues">{issues.map((issue, index) => <li key={`${issue.code}:${issue.path}:${index}`}>
    <span aria-hidden="true">⚠</span> {issue.message}</li>)}</ul>
}

function SelectedKeyInspector({ keyValue, layout, issues, interactionActive, commit, view }: {
  keyValue: Key; layout: KeyboardLayout; issues: readonly ValidationIssue[]; interactionActive: boolean
  commit: KeyInspectorProps['commit']
  view: SelectionInspectorView
}) {
  const unit = layout.editor.measurementUnit
  const keyId = keyValue.id
  const run = (operation: KeyPropertyOperation) => commit(operation)
  const secondary = keyValue.shape.secondary
  return <div className="key-inspector-content">
    {view === 'geometry' && <section><h3>Geometry</h3><div className="inspector-field-grid">
      <NumericField label="Position X" valueU={keyValue.position.x} unit={unit} disabled={interactionActive}
        onCommit={value => run(setKeyPosition(keyId, 'x', value))} />
      <NumericField label="Position Y" valueU={keyValue.position.y} unit={unit} disabled={interactionActive}
        onCommit={value => run(setKeyPosition(keyId, 'y', value))} />
      <NumericField label="Width" valueU={keyValue.shape.primary.width} unit={unit} positive disabled={interactionActive}
        onCommit={value => run(setPrimarySize(keyId, 'width', value))} />
      <NumericField label="Height" valueU={keyValue.shape.primary.height} unit={unit} positive disabled={interactionActive}
        onCommit={value => run(setPrimarySize(keyId, 'height', value))} />
    </div>
    <div className="inspector-subsection"><div className="inspector-subsection-heading"><h4>Secondary</h4>{secondary
      ? <button type="button" disabled={interactionActive} onClick={() => run(removeSecondary(keyId))}>Remove Secondary</button>
      : <button type="button" disabled={interactionActive} onClick={() => run(addSecondary(keyId))}>Add Secondary</button>}</div>
      {secondary && <div className="inspector-field-grid">
        <NumericField label="Offset X" valueU={secondary.offsetX} unit={unit} disabled={interactionActive}
          onCommit={value => run(setSecondaryValue(keyId, 'offsetX', value))} />
        <NumericField label="Offset Y" valueU={secondary.offsetY} unit={unit} disabled={interactionActive}
          onCommit={value => run(setSecondaryValue(keyId, 'offsetY', value))} />
        <NumericField label="Secondary Width" valueU={secondary.width} unit={unit} positive disabled={interactionActive}
          onCommit={value => run(setSecondaryValue(keyId, 'width', value))} />
        <NumericField label="Secondary Height" valueU={secondary.height} unit={unit} positive disabled={interactionActive}
          onCommit={value => run(setSecondaryValue(keyId, 'height', value))} />
      </div>}
    </div>
    <label className="inspector-checkbox"><input type="checkbox" checked={keyValue.shape.stepped}
      disabled={interactionActive} onChange={event => run(setStepped(keyId, event.target.checked))} /> Stepped</label>
    <IssueList issues={sectionIssues(issues, 'geometry')} /></section>}
    {view === 'rotation' && <section><h3>Rotation</h3><NumberField label="Rotation (absolute)" value={keyValue.rotation}
      disabled={interactionActive} onCommit={value => run(setAbsoluteRotation(keyId, value))} />
      <span className="inspector-unit-note">deg · normalized to 0–359.999…</span>
      <IssueList issues={sectionIssues(issues, 'rotation')} /></section>}
    {view === 'style' && <section><h3>Style</h3><label className="inspector-field"><span>Profile</span><select aria-label="Profile"
      value={keyValue.keycapStyle.profile} disabled={interactionActive}
      onChange={event => run(setProfile(keyId, event.target.value as StandardKeycapProfile | 'JEWEL'))}>
      {PROFILES.map(profile => <option key={profile}>{profile}</option>)}</select></label>
      <div className="inspector-row-control"><OptionalNumberField label="Profile Row" value={keyValue.keycapStyle.profileRow}
        disabled={interactionActive} onCommit={value => run(setProfileRow(keyId, value))} />
        <button type="button" disabled={interactionActive || keyValue.keycapStyle.profileRow === undefined}
          onClick={() => run(setProfileRow(keyId, undefined))}>Unset</button>
        {keyValue.keycapStyle.profileRow === undefined && <span className="inspector-unset">Unset</span>}</div>
      {keyValue.keycapStyle.profile === 'JEWEL' ? <>
        <ColorField label="Base Color" value={keyValue.keycapStyle.baseColor} disabled={interactionActive}
          commit={value => run(setJewelColor(keyId, 'baseColor', value))} />
        <ColorField label="Stone Color" value={keyValue.keycapStyle.stoneColor} disabled={interactionActive}
          commit={value => run(setJewelColor(keyId, 'stoneColor', value))} />
      </> : <ColorField label="Color" value={keyValue.keycapStyle.color} disabled={interactionActive}
        commit={value => run(setStandardColor(keyId, value))} />}
      <IssueList issues={sectionIssues(issues, 'style')} /></section>}
    {view === 'legend' && <LegendEditor keyValue={keyValue} issues={sectionIssues(issues, 'legend')} disabled={interactionActive} commit={commit} />}
    {view === 'switch' && <section><h3>Switch</h3><label className="inspector-field"><span>Switch Mount</span>
      <select aria-label="Switch Mount" value={keyValue.switchMount ?? ''} disabled={interactionActive}
        onChange={event => run(setSwitchMount(keyId, (event.target.value || undefined) as SwitchMount | undefined))}>
        {MOUNTS.map(([label, value]) => <option key={label} value={value ?? ''}>{label}</option>)}</select></label>
      <IssueList issues={sectionIssues(issues, 'switch')} /></section>}
  </div>
}

export function SelectionInspectorContent({ layout, selection, issues, interactionActive, commit, commitDocument,
  view, navigate }: KeyInspectorProps & { view: SelectionInspectorView; navigate: (view: SelectionInspectorView) => void }) {
  const count = selection.selectedKeyIds.length
  const key = count === 1 ? layout.keys.find(item => item.id === selection.selectedKeyIds[0]) : undefined
  const selected = new Set(selection.selectedKeyIds)
  const keyIssues = issues.filter(issue => issue.severity === 'warning' && issue.entityId !== undefined && selected.has(issue.entityId)
    && issue.path.startsWith('keys['))
  if (count === 0 || (count === 1 && !key)) return <p className="inspector-empty">No key selected</p>
  return <>
    {view === 'overview' ? <section className="selection-overview">
      <h3>Selection</h3>{key ? <div className="selection-key-summary"><strong>Key</strong><span>{key.id}</span></div>
        : <p className="inspector-selection-summary">{count} keys selected</p>}
      <div className="selection-overview-rows">{(key ? INSPECTOR_SECTIONS : ['membership'] as const).map(section => {
        const warnings = sectionIssues(keyIssues, section).length
        const label = section[0].toUpperCase() + section.slice(1)
        return <button type="button" className="selection-overview-row" key={section} data-inspector-navigation
          onClick={() => navigate(section)} aria-label={`Open ${label}`}>
          <strong>{label}</strong><span className="selection-row-summary">{selectionSectionSummary(layout, selection, section)}</span>
          {warnings > 0 && <small className="selection-row-warning" aria-label={`${label}: ${warnings} warnings`}>⚠ {warnings}</small>}
          <span aria-hidden="true">›</span></button>
      })}</div>
      {keyIssues.length > 0 && <p className="selection-warning-total">⚠ {keyIssues.length} warnings · open a section to review</p>}
    </section> : <>
      <div className="inspector-detail-heading"><button type="button" data-inspector-navigation
        aria-label="Back to Selection overview" onClick={() => navigate('overview')}>‹ {key ? 'Key' : 'Selection'}</button></div>
      {view === 'membership' ? <MembershipSection layout={layout} selection={selection} disabled={interactionActive} commit={commitDocument} />
        : key && <SelectedKeyInspector keyValue={key} layout={layout} issues={keyIssues} view={view}
          interactionActive={interactionActive} commit={commit} />}
    </>}
  </>
}

function SelectionInspectorPanel(props: KeyInspectorProps) {
  const [view, navigate] = useState<SelectionInspectorView>('overview')
  return <SelectionInspectorContent {...props} view={view} navigate={navigate} />
}

export function KeyInspector(props: KeyInspectorProps) {
  const { layout, selection, issues, interactionActive, commitDocument, setSelection } = props
  const [tab, setTab] = useState<InspectorTab>('selection')
  const [draftContext, setDraftContext] = useState(0)
  const navigating = useRef(false)
  const id = useId()
  const switchTab = (next: InspectorTab) => {
    if (next !== tab) { setTab(next); setDraftContext(value => value + 1) }
  }
  return <aside className="key-inspector" aria-label="Key Inspector"><div className="key-inspector-header">
    <span>Inspector</span>{interactionActive && <span className="inspector-locked">Gesture active</span>}</div>
    <div onPointerDownCapture={event => {
      if (event.target instanceof Element && event.target.closest('[data-inspector-navigation]')) navigating.current = true
    }} onPointerUpCapture={() => { queueMicrotask(() => { navigating.current = false }) }}
      onPointerCancelCapture={() => { navigating.current = false }}
      onBlurCapture={event => {
        const target = event.relatedTarget instanceof Element && !!event.relatedTarget.closest('[data-inspector-navigation]')
        if (discardNavigationBlur(navigating.current, target)) event.stopPropagation()
      }}>
    <div className="inspector-tabs" role="tablist" aria-label="Inspector target">{(['selection', 'entities'] as const).map(item =>
      <button type="button" role="tab" data-inspector-navigation key={item} id={`${id}-${item}-tab`}
        aria-controls={`${id}-${item}-panel`} aria-selected={tab === item} tabIndex={tab === item ? 0 : -1}
        onClick={() => switchTab(item)} onKeyDown={event => {
          if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
            event.preventDefault()
            const next = event.key === 'Home' ? 'selection' : event.key === 'End' ? 'entities' : item === 'selection' ? 'entities' : 'selection'
            switchTab(next)
            const button = event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`#${CSS.escape(id + '-' + next + '-tab')}`)
            button?.focus()
          }
        }}>{item === 'selection' ? 'Selection' : 'Entities'}</button>)}</div>
    <div className="key-inspector-content" role="tabpanel" id={`${id}-selection-panel`} aria-labelledby={`${id}-selection-tab`} hidden={tab !== 'selection'}>
      {tab === 'selection' && <SelectionInspectorPanel key={selectionContext(selection)} {...props} />}
    </div>
    <div className="key-inspector-content" role="tabpanel" id={`${id}-entities-panel`} aria-labelledby={`${id}-entities-tab`} hidden={tab !== 'entities'}>
      <EntityManager layout={layout} selection={selection} issues={issues} disabled={interactionActive} active={tab === 'entities'}
        draftContext={draftContext} commit={commitDocument} setSelection={setSelection} />
    </div>
    </div>
  </aside>
}
