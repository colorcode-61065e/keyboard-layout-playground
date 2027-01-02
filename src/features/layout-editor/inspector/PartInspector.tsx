import { useTranslation } from 'react-i18next'
import type { DocumentOperation, DocumentTransactionStatus } from '../../../core/editor/documentTransaction'
import type { KeyboardLayout, LayoutPart } from '../../../core/model/layout'
import { mmToU } from '../../../core/units/measurement'
import type { ValidationIssue } from '../../../core/validation/layout'
import { ChoiceGroup } from '../../../shared/ui/ChoiceGroup'
import '../../../shared/i18n/i18n'
import { bulkValue } from './bulkProperties'
import type { BulkValue } from './bulkProperties'
import { ColorField } from './ColorField'
import { DraftTextField, NumericField } from './DraftFields'
import { inspectorSectionIssues } from './inspectorNavigation'
import { IssueList } from './InspectorIssueList'
import { formatMeasurement, parseMeasurement } from './measurement'
import { setDiameter, setFootprint, setPartColor, setPartPosition, setPartRotation, setPush } from './partPropertyOperations'
import { RotationField } from './RotationField'

/** The sizes knobs are sold in, in mm. */
const DIAMETERS = ['12', '15', '19'] as const

/** A size shared by all of them, or empty with "Mixed values"; what is typed goes to all. */
function SizeField({ label, state, unit, disabled, commit }: {
  label: string; state: BulkValue<number>; unit: 'u' | 'mm'; disabled: boolean; commit: (valueU: number) => DocumentTransactionStatus
}) {
  const { t } = useTranslation()
  const display = state.kind === 'same' ? formatMeasurement(state.value, unit) : ''
  return <DraftTextField key={`${display}:${state.kind}:${disabled}`} label={`${label} (${unit})`} formalDisplay={display} inputMode="decimal"
    placeholder={state.kind === 'same' ? undefined : t('common.states.mixed')} disabled={disabled} parse={draft => {
      const result = parseMeasurement(draft, unit)
      if (!result.ok) return { ...result, errorId: 'settings.error.finite' }
      if (result.valueU <= 0) return { ok: false, message: 'Use a value greater than 0.', errorId: 'settings.error.positive' }
      return { ok: true, value: String(result.valueU) }
    }} commit={value => commit(Number(value))} />
}

/** One knob or several. Where several are, each keeps its own place and turn: only what they can share is offered. */
export function PartInspector({ parts, layout, section, issues, disabled, commit, preview }: {
  parts: readonly LayoutPart[]
  layout: KeyboardLayout
  section: 'geometry' | 'rotation' | 'style'
  issues: readonly ValidationIssue[]
  disabled: boolean
  commit: (operation: DocumentOperation) => DocumentTransactionStatus
  preview: (operation: DocumentOperation | undefined) => void
}) {
  const { t } = useTranslation()
  const unit = layout.editor.measurementUnit
  const ids = parts.map(part => part.id)
  const one = parts.length === 1 ? parts[0] : undefined
  const issueList = <IssueList issues={inspectorSectionIssues(issues, section)} />
  if (section === 'rotation') return one ? <section className="inspector-section">
    <RotationField rotation={one.rotation} disabled={disabled} commit={value => commit(setPartRotation(one.id, value))}
      preview={value => preview(value === undefined ? undefined : setPartRotation(one.id, value))} />
    <span className="inspector-unit-note">{t('inspector.fields.rotationHelp')}</span>
    {issueList}</section> : null
  if (section === 'style') {
    const color = bulkValue(parts.map(part => part.color)), pushes = parts.filter(part => part.push).length
    return <section className="inspector-section">
      <ColorField label={t('inspector.fields.color')} value={color.kind === 'same' ? color.value : undefined}
        stateLabel={color.kind === 'same' ? undefined : t('common.states.mixed')} disabled={disabled}
        applyLabel={one ? undefined : t('inspector.fields.applyField', { field: t('inspector.fields.color') })}
        commit={value => commit(setPartColor(ids, value))} />
      <label className="inspector-checkbox"><input type="checkbox" checked={pushes === parts.length} disabled={disabled}
        aria-checked={pushes > 0 && pushes < parts.length ? 'mixed' : pushes > 0}
        ref={element => { if (element) element.indeterminate = pushes > 0 && pushes < parts.length }}
        onChange={() => commit(setPush(ids, pushes < parts.length))} /> {t('inspector.parts.push')}</label>
      {issueList}</section>
  }
  const held = parts.map(part => DIAMETERS.find(mm => Math.abs(mmToU(Number(mm)) - part.circle.diameter) < 1e-9) ?? 'other')
  return <section className="inspector-section inspector-geometry-section inspector-part-fields">
    <ChoiceGroup variant="segment" label={t('inspector.parts.diameter')} disabled={disabled}
      value={held[0] === 'other' ? undefined : held[0]} mixed={held}
      options={DIAMETERS.map(mm => ({ value: mm, label: `${mm}mm` }))}
      onChange={value => commit(setDiameter(ids, mmToU(Number(value))))} />
    {/* Always in mm, whatever the unit of the layout: that is how knobs are measured. */}
    <SizeField label={t('inspector.parts.diameter')} state={bulkValue(parts.map(part => part.circle.diameter))} unit="mm" disabled={disabled}
      commit={value => commit(setDiameter(ids, value))} />
    <div className="inspector-field-grid">
      {one && (['x', 'y'] as const).map(axis => <NumericField key={axis} label={t(axis === 'x' ? 'inspector.fields.positionX' : 'inspector.fields.positionY')}
        valueU={one.position[axis]} unit={unit} disabled={disabled} onCommit={value => commit(setPartPosition(one.id, axis, value))} />)}
      {(['width', 'height'] as const).map(field => <SizeField key={field} label={t(`inspector.parts.${field}`)} unit={unit} disabled={disabled}
        state={bulkValue(parts.map(part => part.shape.primary[field]))} commit={value => commit(setFootprint(ids, field, value))} />)}
    </div>
    <small className="inspector-unit-note">{t('inspector.parts.footprintHelp')}</small>
    {issueList}</section>
}
