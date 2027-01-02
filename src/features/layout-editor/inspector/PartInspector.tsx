import { useTranslation } from 'react-i18next'
import type { DocumentOperation, DocumentTransactionStatus } from '../../../core/editor/documentTransaction'
import { almostEqual, anglesAlmostEqual } from '../../../core/geometry/angle'
import type { Board, Encoder, KeyboardLayout, LayoutPart, Trackball } from '../../../core/model/layout'
import { BALL_DIAMETERS_MM, BOARD_TYPES, boardTypeOf, trackballHasBase } from '../../../core/model/partSizes'
import { mmToU } from '../../../core/units/measurement'
import type { ValidationIssue } from '../../../core/validation/layout'
import { ChoiceGroup } from '../../../shared/ui/ChoiceGroup'
import '../../../shared/i18n/i18n'
import { bulkValue } from './bulkProperties'
import type { BulkValue } from './bulkProperties'
import { ColorField } from './ColorField'
import { DraftTextField, NumberField, NumericField } from './DraftFields'
import { inspectorSectionIssues } from './inspectorNavigation'
import { IssueList } from './InspectorIssueList'
import { formatInspectorNumber, formatMeasurement, parseFiniteDraft, parseMeasurement, signedDegrees } from './measurement'
import { fitBaseToBall, setBallOffset, setBaseColor, setBoardLabel, setBoardType, setDiameter, setFootprint, setGuideBase, setPartColor, setPartPosition, setPartRotation,
  setPush } from './partPropertyOperations'
import { QuarterTurns, RotationField } from './RotationField'

/** The sizes knobs are sold in, in mm. */
const KNOB_DIAMETERS = ['12', '15', '19'] as const
const BALL_DIAMETERS = BALL_DIAMETERS_MM.map(String)

type Commit = (operation: DocumentOperation) => DocumentTransactionStatus
interface FieldsProps<T extends LayoutPart> { parts: readonly T[]; unit: 'u' | 'mm'; disabled: boolean; commit: Commit }

const isOnly = <K extends LayoutPart['kind']>(parts: readonly LayoutPart[], kind: K): parts is readonly Extract<LayoutPart, { kind: K }>[] =>
  parts.every(part => part.kind === kind)

/** A size shared by all of them, or empty with "Mixed values"; what is typed goes to all. */
function SizeField({ label, state, unit, signed = false, disabled, commit }: {
  label: string; state: BulkValue<number>; unit: 'u' | 'mm'; signed?: boolean; disabled: boolean; commit: (valueU: number) => DocumentTransactionStatus
}) {
  const { t } = useTranslation()
  const display = state.kind === 'same' ? formatMeasurement(state.value, unit) : ''
  return <DraftTextField key={`${display}:${state.kind}:${disabled}`} label={`${label} (${unit})`} formalDisplay={display} inputMode="decimal"
    placeholder={state.kind === 'same' ? undefined : t('common.states.mixed')} disabled={disabled} parse={draft => {
      const result = parseMeasurement(draft, unit)
      if (!result.ok) return { ...result, errorId: 'settings.error.finite' }
      if (!signed && result.valueU <= 0) return { ok: false, message: 'Use a value greater than 0.', errorId: 'settings.error.positive' }
      return { ok: true, value: String(result.valueU) }
    }} commit={value => commit(Number(value))} />
}

/** The usual diameters at a click, and any other typed. Always in mm, whatever the unit of the layout: that is how knobs and balls are measured. */
function DiameterFields({ label, choices, variant, parts, disabled, commit }: {
  label: string; choices: readonly string[]; variant: 'segment' | 'grid'; parts: readonly (Encoder | Trackball)[]; disabled: boolean; commit: Commit
}) {
  const ids = parts.map(part => part.id)
  const held = parts.map(part => choices.find(mm => Math.abs(mmToU(Number(mm)) - part.circle.diameter) < 1e-9) ?? 'other')
  return <>
    <ChoiceGroup variant={variant} label={label} disabled={disabled}
      value={held[0] === 'other' ? undefined : held[0]} mixed={held}
      options={choices.map(mm => ({ value: mm, label: `${mm}mm` }))}
      onChange={value => commit(setDiameter(ids, mmToU(Number(value))))} />
    <SizeField label={label} state={bulkValue(parts.map(part => part.circle.diameter))} unit="mm" disabled={disabled}
      commit={value => commit(setDiameter(ids, value))} />
  </>
}

/** The place of the one part there is, and the size of its footprint or that of all of them. */
function FootprintFields({ parts, unit, sizeUnit, width, height, disabled, commit }: FieldsProps<LayoutPart> & { sizeUnit: 'u' | 'mm'; width: string; height: string }) {
  const { t } = useTranslation()
  const ids = parts.map(part => part.id), one = parts.length === 1 ? parts[0] : undefined
  return <div className="inspector-field-grid">
    {one && (['x', 'y'] as const).map(axis => <NumericField key={axis} label={t(axis === 'x' ? 'inspector.fields.positionX' : 'inspector.fields.positionY')}
      valueU={one.position[axis]} unit={unit} disabled={disabled} onCommit={value => commit(setPartPosition(one.id, axis, value))} />)}
    {([['width', width], ['height', height]] as const).map(([field, label]) => <SizeField key={field} label={label} unit={sizeUnit} disabled={disabled}
      state={bulkValue(parts.map(part => part.shape.primary[field]), almostEqual)} commit={value => commit(setFootprint(ids, field, value))} />)}
  </div>
}

function TrackballFields({ parts, unit, disabled, commit }: FieldsProps<Trackball>) {
  const { t } = useTranslation()
  const ids = parts.map(part => part.id)
  return <>
    <DiameterFields label={t('inspector.parts.ballDiameter')} choices={BALL_DIAMETERS} variant="grid" parts={parts} disabled={disabled} commit={commit} />
    <FootprintFields parts={parts} unit={unit} sizeUnit={unit} disabled={disabled} commit={commit}
      width={t('inspector.parts.baseWidth')} height={t('inspector.parts.baseHeight')} />
    <div className="inspector-part-actions">
      <button type="button" disabled={disabled} onClick={() => commit(setGuideBase(ids))}>{t('inspector.parts.guideBase')}</button>
      <button type="button" disabled={disabled} onClick={() => commit(fitBaseToBall(ids))}>{t('inspector.parts.fitBase')}</button>
    </div>
    <div className="inspector-field-grid">
      {(['x', 'y'] as const).map(axis => <SizeField key={axis} label={t(axis === 'x' ? 'inspector.parts.ballOffsetX' : 'inspector.parts.ballOffsetY')} unit="mm" signed
        disabled={disabled} state={bulkValue(parts.map(part => part.circle.offset[axis]), almostEqual)} commit={value => commit(setBallOffset(ids, axis, value))} />)}
    </div>
    <small className="inspector-unit-note">{t('inspector.parts.baseHelp')}</small>
  </>
}

/** The color of the bases there are. A ball without one neither shows nor takes a color for it. */
function BaseColorField({ parts, disabled, commit }: Omit<FieldsProps<Trackball>, 'unit'>) {
  const { t } = useTranslation()
  const label = t('inspector.parts.baseColor'), based = parts.filter(trackballHasBase)
  const color = bulkValue((based.length > 0 ? based : parts).map(part => part.baseColor))
  return <ColorField label={label} value={color.kind === 'same' ? color.value : undefined}
    stateLabel={color.kind === 'same' ? undefined : t('common.states.mixed')} disabled={disabled || based.length === 0}
    applyLabel={parts.length === 1 ? undefined : t('inspector.fields.applyField', { field: label })}
    commit={value => commit(setBaseColor(based.map(part => part.id), value))} />
}

function BoardFields({ parts, unit, disabled, commit }: FieldsProps<Board>) {
  const { t } = useTranslation()
  const ids = parts.map(part => part.id)
  const held = parts.map(part => boardTypeOf(part.shape.primary)?.id ?? 'free')
  const name = bulkValue(parts.map(part => part.label ?? '')), shownName = name.kind === 'same' ? name.value : ''
  return <>
    {/* "Custom" is what a size of one's own is called, so there is nothing to choose it for. */}
    <ChoiceGroup variant="grid" columns={2} label={t('inspector.parts.boardType')} disabled={disabled} value={held[0]} mixed={held}
      options={[...BOARD_TYPES.map(type => ({ value: type.id, label: t(`inspector.parts.boardTypes.${type.id}`) })),
        { value: 'free' as const, label: t('inspector.parts.boardTypes.free'), disabled: !held.includes('free') }]}
      onChange={value => { const type = BOARD_TYPES.find(({ id }) => id === value); if (type) commit(setBoardType(ids, type)) }} />
    <FootprintFields parts={parts} unit={unit} sizeUnit="mm" disabled={disabled} commit={commit}
      width={t('inspector.fields.width')} height={t('inspector.fields.height')} />
    <DraftTextField key={`${name.kind}:${shownName}:${disabled}`} label={t('inspector.parts.boardName')} formalDisplay={shownName}
      placeholder={name.kind === 'same' ? undefined : t('common.states.mixed')} disabled={disabled} commit={value => commit(setBoardLabel(ids, value))} />
    <small className="inspector-unit-note">{t('inspector.parts.boardHelp')}</small>
  </>
}

/** One angle for all of them, each turned about its own corner as in the field for one. */
function SharedRotation({ parts, disabled, commit }: { parts: readonly LayoutPart[]; disabled: boolean; commit: Commit }) {
  const { t } = useTranslation()
  const state = bulkValue(parts.map(part => part.rotation), anglesAlmostEqual), label = t('inspector.parts.rotationAll')
  const apply = (value: number) => commit(setPartRotation(parts.map(part => part.id), value))
  if (state.kind === 'same') return <NumberField label={label} value={signedDegrees(state.value)} disabled={disabled} onCommit={apply} />
  return <DraftTextField key={`mixed:${disabled}`} label={label} formalDisplay="" inputMode="decimal" placeholder={t('common.states.mixed')} disabled={disabled} parse={draft => {
    const value = parseFiniteDraft(draft)
    return value === undefined ? { ok: false, message: 'Enter a finite number.', errorId: 'settings.error.finite' } : { ok: true, value: formatInspectorNumber(value) }
  }} commit={value => apply(Number(value))} />
}

/** One part or several of one kind. Where several are, each keeps its own place: only what they can share is offered. */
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
  if (section === 'rotation') return <section className="inspector-section">
    {isOnly(parts, 'board') && <QuarterTurns rotations={parts.map(part => part.rotation)} disabled={disabled} commit={value => commit(setPartRotation(ids, value))} />}
    {one ? <RotationField rotation={one.rotation} disabled={disabled} commit={value => commit(setPartRotation(ids, value))}
      preview={value => preview(value === undefined ? undefined : setPartRotation(ids, value))} />
      : <SharedRotation parts={parts} disabled={disabled} commit={commit} />}
    <span className="inspector-unit-note">{t('inspector.fields.rotationHelp')}</span>
    {issueList}</section>
  if (section === 'style') {
    const color = bulkValue(parts.flatMap(part => part.kind === 'board' ? [] : [part.color])), pushes = parts.filter(part => part.kind === 'encoder' && part.push).length
    const label = t(isOnly(parts, 'trackball') ? 'inspector.parts.ballColor' : 'inspector.fields.color')
    return <section className="inspector-section">
      <ColorField label={label} value={color.kind === 'same' ? color.value : undefined}
        stateLabel={color.kind === 'same' ? undefined : t('common.states.mixed')} disabled={disabled}
        applyLabel={one ? undefined : t('inspector.fields.applyField', { field: label })}
        commit={value => commit(setPartColor(ids, value))} />
      {isOnly(parts, 'trackball') && <BaseColorField parts={parts} disabled={disabled} commit={commit} />}
      {isOnly(parts, 'encoder') && <label className="inspector-checkbox"><input type="checkbox" checked={pushes === parts.length} disabled={disabled}
        aria-checked={pushes > 0 && pushes < parts.length ? 'mixed' : pushes > 0}
        ref={element => { if (element) element.indeterminate = pushes > 0 && pushes < parts.length }}
        onChange={() => commit(setPush(ids, pushes < parts.length))} /> {t('inspector.parts.push')}</label>}
      {issueList}</section>
  }
  const fields = { unit, disabled, commit }
  return <section className="inspector-section inspector-geometry-section inspector-part-fields">
    {isOnly(parts, 'encoder') && <>
      <DiameterFields label={t('inspector.parts.diameter')} choices={KNOB_DIAMETERS} variant="segment" parts={parts} disabled={disabled} commit={commit} />
      <FootprintFields parts={parts} {...fields} sizeUnit={unit} width={t('inspector.parts.width')} height={t('inspector.parts.height')} />
      <small className="inspector-unit-note">{t('inspector.parts.footprintHelp')}</small></>}
    {isOnly(parts, 'trackball') && <TrackballFields parts={parts} {...fields} />}
    {isOnly(parts, 'board') && <BoardFields parts={parts} {...fields} />}
    {issueList}</section>
}
