import { ColorField } from './ColorField'
import { useState } from 'react'
import type { Key, LegendPosition, MeasurementUnit, StandardKeycapProfile, SwitchMount } from '../../../core/model/layout'
import type { KeyPropertyOperation, PropertyTransactionStatus } from '../../../core/editor/propertyTransaction'
import { DraftTextField } from './DraftFields'
import { formatMeasurement, parseMeasurement } from './measurement'
import { bulkLegendSizeOperations, bulkColorKind, bulkGeometryValue, bulkValue, forSelectedKeys, planLegendMove } from './bulkProperties'
import type { BulkValue } from './bulkProperties'
import { setJewelColor, setPrimarySize, setProfile, setStandardColor, setSwitchMount } from './keyPropertyOperations'
import { setLegendDefaultColor } from './legendOperations'
import { useTranslation } from 'react-i18next'
import { ChoiceGroup } from '../../../shared/ui/ChoiceGroup'
import { Slider } from '../../../shared/ui/Slider'
import { legendPositionLabel, legendPositionSections, switchMountChoices, UNSET } from './choiceOptions'
import '../../../shared/i18n/i18n'

const PROFILES: readonly (StandardKeycapProfile | 'JEWEL')[] = ['SA', 'DSA', 'DCS', 'OEM', 'CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK', 'JEWEL']
const BUILT_IN_LEGEND_SIZE = 3
export type BulkCommit = (operations: readonly KeyPropertyOperation[]) => PropertyTransactionStatus

type FieldProps = { label: string; ariaLabel?: string; state: BulkValue<string | number>; disabled: boolean
  commit: (value: string) => PropertyTransactionStatus; format?: (value: string | number) => string
  parse?: (value: string) => { ok: true; value: string } | { ok: false; message: string }; blur?: boolean }
function BulkField({ label, ariaLabel, state, disabled, commit, format = String, parse, blur = false }: FieldProps) {
  const { t } = useTranslation()
  const display = state.kind === 'same' ? format(state.value) : ''
  return <div className="bulk-property-field"><DraftTextField key={JSON.stringify([label, state, disabled])}
    label={label} ariaLabel={ariaLabel} formalDisplay={display} placeholder={state.kind === 'same' ? format(state.value)
      : t(state.kind === 'mixed' ? 'common.states.mixed' : state.kind === 'unset' ? 'common.states.unset' : 'common.states.notApplicable')}
    disabled={disabled || state.kind === 'not-applicable'} parse={parse} commit={commit}
    applyLabel={blur ? undefined : t('inspector.fields.applyField', { field: label })} /></div>
}
function BulkColorField({ label, ariaLabel, state, disabled, commit }: FieldProps) {
  const { t } = useTranslation()
  return <ColorField label={label} ariaLabel={ariaLabel}
    value={state.kind === 'same' ? String(state.value) : undefined}
    stateLabel={state.kind === 'same' ? undefined : state.kind === 'mixed' ? t('common.states.mixed') : state.kind === 'unset' ? t('common.states.unset') : t('common.states.notApplicable')}
    disabled={disabled || state.kind === 'not-applicable'} commit={commit} applyLabel={t('inspector.fields.applyField', { field: label })} />
}
function BulkSelect({ label, state, disabled, options, commit, allowUnset = false }: {
  label: string; state: BulkValue<string>; disabled: boolean; options: readonly string[]; allowUnset?: boolean
  commit: (value: string) => PropertyTransactionStatus
}) {
  const { t } = useTranslation()
  const [error, setError] = useState(false)
  return <label className="inspector-field"><span>{label}</span><select aria-label={label} disabled={disabled}
    value={state.kind === 'same' ? state.value : state.kind === 'unset' ? '' : '__mixed'}
    onChange={event => setError(commit(event.target.value) === 'rejected')}>
    {state.kind === 'mixed' && <option value="__mixed" disabled>{t('common.states.mixed')}</option>}
    {allowUnset && <option value="">{t('common.states.unset')}</option>}
    {options.map(option => <option key={option} value={option}>{option}</option>)}
  </select>{error && <small role="alert">{t('settings.error.rejected')}</small>}</label>
}
/** The switch type of every selected Key, as tiles; differing types show as dots, with nothing chosen. */
function BulkSwitchMount({ keys, disabled, commit }: {
  keys: readonly Key[]; disabled: boolean; commit: (value: SwitchMount | typeof UNSET) => PropertyTransactionStatus
}) {
  const { t } = useTranslation()
  const [error, setError] = useState(false)
  const held = keys.map(key => key.switchMount ?? UNSET)
  return <div className="inspector-choice-field">
    <ChoiceGroup variant="grid" columns={3} label={t('inspector.fields.switchMount')} value={held[0]} mixed={held}
      options={switchMountChoices(t)} disabled={disabled} onChange={value => setError(commit(value) === 'rejected')} />
    {error && <small role="alert">{t('settings.error.rejected')}</small>}
  </div>
}

/**
 * The default legend size of every selected Key, as a 1–9 slider. Differing sizes show as dots with no
 * thumb ("Mixed values"), all unset as a hollow thumb at the built-in 3; moving it sets every Key.
 */
function BulkLegendSize({ keys, disabled, commit, preview }: {
  keys: readonly Key[]; disabled: boolean; commit: (value: number) => PropertyTransactionStatus
  preview: (value: number | undefined) => void
}) {
  const { t } = useTranslation()
  const state = bulkValue(keys.map(key => key.legend.defaultSize))
  const label = t('inspector.legend.defaultSize')
  const held = keys.map(key => key.legend.defaultSize ?? BUILT_IN_LEGEND_SIZE)
  const shown = state.kind === 'same' ? String(state.value) : state.kind === 'unset' ? t('inspector.legend.builtInSize') : t('common.states.mixed')
  return <div className="inspector-field legend-size-field">
    <div className="inspector-slider-heading">
      <span>{t('inspector.selection.summaries.defaultSize')}</span>
      <output className="inspector-slider-value" aria-hidden="true" data-inherited={state.kind !== 'same' || undefined}>{shown}</output>
    </div>
    <Slider label={label} min={1} max={9} step={1} ticks disabled={disabled}
      value={state.kind === 'same' ? state.value : BUILT_IN_LEGEND_SIZE} inherited={state.kind === 'unset'}
      mixed={state.kind === 'mixed' ? held : undefined}
      valueText={value => value === undefined || (state.kind === 'unset' && value === BUILT_IN_LEGEND_SIZE) ? shown : String(value)}
      onInput={value => preview(value)} onCancel={() => preview(undefined)} onCommit={value => commit(value)} />
    <div className="inspector-slider-scale" aria-hidden="true"><span>1</span><span>9</span></div>
  </div>
}

function MoveLegend({ keys, disabled, commit }: { keys: readonly Key[]; disabled: boolean; commit: BulkCommit }) {
  const { t } = useTranslation()
  const [from, setFrom] = useState<LegendPosition>('center')
  const [to, setTo] = useState<LegendPosition>('top-left')
  const [message, setMessage] = useState<'rejected' | 'noop' | 'moved'>()
  const plan = planLegendMove(keys, from, to)
  const positionLabel = (position: LegendPosition) => legendPositionLabel(position, t)
  return <section className="inspector-subsection"><h4>{t('inspector.legend.moveTitle')}</h4>
    <div className="legend-move-controls">
      {(['from', 'to'] as const).map(field => <ChoiceGroup key={field} variant="grid" columns={3}
        label={t(`inspector.legend.${field}`)} value={field === 'from' ? from : to} disabled={disabled}
        sections={legendPositionSections(t)}
        onChange={next => { (field === 'from' ? setFrom : setTo)(next); setMessage(undefined) }} />)}
      <button type="button" disabled={disabled || plan.collisionKeyIds.length > 0} onClick={() => {
        const status = commit(plan.operations)
        setMessage(status === 'rejected' ? 'rejected' : status === 'noop' ? 'noop' : 'moved')
      }}>{t('inspector.legend.move')}</button>
    </div>
    {plan.collisionKeyIds.length > 0 && <p role="alert">{t('inspector.legend.moveCollision', { count: plan.collisionKeyIds.length, position: positionLabel(to) })}</p>}
    <p className="settings-help">{t('inspector.legend.moveHelp')}</p>
    {message && <p role={message === 'rejected' ? 'alert' : 'status'}>{t(`inspector.legend.moveStatus.${message}`)}</p>}
  </section>
}

export function MultiKeyPropertyEditor({ keys, view, unit, disabled, commit, preview = () => {} }: {
  keys: readonly Key[]; view: 'geometry' | 'style' | 'switch' | 'legend'; unit: MeasurementUnit; disabled: boolean; commit?: BulkCommit
  /** Shows a size being dragged on the canvas for every selected Key; `undefined` stops it. */
  preview?: (operations: readonly KeyPropertyOperation[] | undefined) => void
}) {
  const { t } = useTranslation()
  const locked = disabled || !commit
  const run: BulkCommit = commit ?? (() => 'rejected')
  const apply = (make: (id: string) => KeyPropertyOperation) => run(forSelectedKeys(keys, make))
  const kind = bulkColorKind(keys)
  const section = t(`inspector.selection.sections.${view}`)
  return <section className="multi-key-property-editor"><h3>{t('inspector.fields.multiTitle', { section, count: keys.length })}</h3>
    <p className="settings-help">{t('inspector.fields.multiHelp')}</p>
    {view === 'geometry' && <>{(['width', 'height'] as const).map(field => <BulkField key={field}
      label={t(field === 'width' ? 'inspector.fields.width' : 'inspector.fields.height') + ' (' + unit + ')'} state={bulkGeometryValue(keys, field)}
      format={value => formatMeasurement(Number(value), unit)} disabled={locked} blur parse={draft => {
        const parsed = parseMeasurement(draft, unit)
        return !parsed.ok ? { ...parsed, errorId: 'settings.error.finite' }
          : parsed.valueU <= 0 ? { ok: false, message: 'Use a value greater than 0.', errorId: 'settings.error.positive' }
          : { ok: true, value: String(parsed.valueU) }
      }} commit={value => apply(id => setPrimarySize(id, field, Number(value)))} />)}
      <p className="settings-help">{t('inspector.fields.primarySizeHelp')}</p></>}
    {view === 'style' && <><BulkSelect label={t('inspector.fields.profile')} state={bulkValue(keys.map(key => key.keycapStyle.profile))}
      options={PROFILES} disabled={locked} commit={value => apply(id => setProfile(id, value as StandardKeycapProfile | 'JEWEL'))} />
      {kind === 'mixed' ? <><BulkColorField label={t('inspector.fields.color')} state={{ kind: 'not-applicable', reason: 'Mixed profile types' }} disabled commit={() => 'rejected'} />
        <p className="settings-help">{t('inspector.fields.mixedProfilesHelp')}</p></>
        : kind === 'standard' ? <BulkColorField label={t('inspector.fields.color')} state={bulkValue(keys.map(key => key.keycapStyle.color))} disabled={locked}
          commit={value => apply(id => setStandardColor(id, value))} />
          : (['baseColor', 'stoneColor'] as const).map(field => <BulkColorField key={field} label={t(field === 'baseColor' ? 'inspector.fields.baseColor' : 'inspector.fields.stoneColor')}
            state={bulkValue(keys.map(key => key.keycapStyle[field]))} disabled={locked} commit={value => apply(id => setJewelColor(id, field, value))} />)}
    </>}
    {view === 'switch' && <BulkSwitchMount keys={keys} disabled={locked}
      commit={value => apply(id => setSwitchMount(id, value === UNSET ? undefined : value))} />}
    {view === 'legend' && <><BulkColorField label={t('inspector.selection.summaries.defaultColor')} ariaLabel={t('inspector.legend.defaultColor')} state={bulkValue(keys.map(key => key.legend.defaultColor))}
      disabled={locked} commit={value => apply(id => setLegendDefaultColor(id, value))} />
      <BulkLegendSize keys={keys} disabled={locked} commit={value => run(bulkLegendSizeOperations(keys, value))}
        preview={value => preview(value === undefined ? undefined : bulkLegendSizeOperations(keys, value))} />
      <p className="settings-help">{t('inspector.fields.legendOverridesHelp')}</p>
      <MoveLegend keys={keys} disabled={locked} commit={run} /></>}
  </section>
}
