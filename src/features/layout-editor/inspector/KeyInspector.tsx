import { useState } from 'react'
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

function sectionIssues(issues: readonly ValidationIssue[], section: 'geometry' | 'rotation' | 'style' | 'switch') {
  return issues.filter(issue => {
    if (section === 'geometry') return issue.path.includes('.position') || issue.path.includes('.shape')
    if (section === 'rotation') return issue.path.endsWith('.rotation')
    if (section === 'style') return issue.path.includes('.keycapStyle')
    return issue.path.endsWith('.switchMount')
  })
}

function legendIssues(issues: readonly ValidationIssue[]) {
  return issues.filter(issue => issue.path.includes('.legend.'))
}

function SelectedKeyInspector({ keyValue, layout, issues, interactionActive, commit }: {
  keyValue: Key; layout: KeyboardLayout; issues: readonly ValidationIssue[]; interactionActive: boolean
  commit: KeyInspectorProps['commit']
}) {
  const unit = layout.editor.measurementUnit
  const keyId = keyValue.id
  const run = (operation: KeyPropertyOperation) => commit(operation)
  const secondary = keyValue.shape.secondary
  return <div className="key-inspector-content">
    <section><h3>Key</h3><label className="inspector-field"><span>ID</span>
      <input aria-label="Key ID" value={keyId} readOnly /></label></section>
    <section><h3>Geometry</h3><div className="inspector-field-grid">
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
    <IssueList issues={sectionIssues(issues, 'geometry')} /></section>
    <section><h3>Rotation</h3><NumberField label="Rotation (absolute)" value={keyValue.rotation}
      disabled={interactionActive} onCommit={value => run(setAbsoluteRotation(keyId, value))} />
      <span className="inspector-unit-note">deg · normalized to 0–359.999…</span>
      <IssueList issues={sectionIssues(issues, 'rotation')} /></section>
    <section><h3>Style</h3><label className="inspector-field"><span>Profile</span><select aria-label="Profile"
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
      <IssueList issues={sectionIssues(issues, 'style')} /></section>
    <LegendEditor keyValue={keyValue} issues={legendIssues(issues)} disabled={interactionActive} commit={commit} />
    <section><h3>Switch</h3><label className="inspector-field"><span>Switch Mount</span>
      <select aria-label="Switch Mount" value={keyValue.switchMount ?? ''} disabled={interactionActive}
        onChange={event => run(setSwitchMount(keyId, (event.target.value || undefined) as SwitchMount | undefined))}>
        {MOUNTS.map(([label, value]) => <option key={label} value={value ?? ''}>{label}</option>)}</select></label>
      <IssueList issues={sectionIssues(issues, 'switch')} /></section>
    {issues.length > 0 && <section className="inspector-warning-summary"><h3>Warnings ({issues.length})</h3></section>}
  </div>
}

export function KeyInspector({ layout, selection, issues, interactionActive, commit }: KeyInspectorProps) {
  const count = selection.selectedKeyIds.length
  const key = count === 1 ? layout.keys.find(item => item.id === selection.selectedKeyIds[0]) : undefined
  const keyIssues = key ? issues.filter(issue => issue.severity === 'warning' && issue.entityId === key.id) : []
  return <aside className="key-inspector" aria-label="Key Inspector"><div className="key-inspector-header">
    <span>Inspector</span>{interactionActive && <span className="inspector-locked">Gesture active</span>}</div>
    {count === 0 ? <p className="inspector-empty">No key selected</p>
      : count > 1 ? <p className="inspector-empty">{count} keys selected</p>
        : key ? <SelectedKeyInspector key={key.id} keyValue={key} layout={layout} issues={keyIssues}
          interactionActive={interactionActive} commit={commit} /> : <p className="inspector-empty">No key selected</p>}
  </aside>
}
