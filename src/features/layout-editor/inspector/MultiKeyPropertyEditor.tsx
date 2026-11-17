import { ColorField } from './ColorField'
import { useState } from 'react'
import type { Key, LegendPosition, MeasurementUnit, StandardKeycapProfile, SwitchMount } from '../../../core/model/layout'
import { LEGEND_POSITIONS } from '../../../core/model/layout'
import type { KeyPropertyOperation, PropertyTransactionStatus } from '../../../core/editor/propertyTransaction'
import { DraftTextField } from './DraftFields'
import { formatMeasurement, parseFiniteDraft, parseMeasurement } from './measurement'
import { bulkLegendSizeOperations, bulkColorKind, bulkGeometryValue, bulkValue, forSelectedKeys, planLegendMove } from './bulkProperties'
import type { BulkValue } from './bulkProperties'
import { setJewelColor, setPrimarySize, setProfile, setStandardColor, setSwitchMount } from './keyPropertyOperations'
import { setLegendDefaultColor } from './legendOperations'
import { useTranslation } from 'react-i18next'
import '../../../shared/i18n/i18n'

const PROFILES: readonly (StandardKeycapProfile | 'JEWEL')[] = ['SA', 'DSA', 'DCS', 'OEM', 'CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK', 'JEWEL']
const MOUNTS: readonly SwitchMount[] = ['mx', 'choc-v1', 'choc-v2', 'alps', 'other']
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
const POSITION_KEYS: Record<LegendPosition, string> = {
  'top-left': 'topLeft', 'top-center': 'topCenter', 'top-right': 'topRight', 'center-left': 'centerLeft', center: 'center',
  'center-right': 'centerRight', 'bottom-left': 'bottomLeft', 'bottom-center': 'bottomCenter', 'bottom-right': 'bottomRight',
  'front-left': 'frontLeft', 'front-center': 'frontCenter', 'front-right': 'frontRight',
}
function MoveLegend({ keys, disabled, commit }: { keys: readonly Key[]; disabled: boolean; commit: BulkCommit }) {
  const { t } = useTranslation()
  const [from, setFrom] = useState<LegendPosition>('center')
  const [to, setTo] = useState<LegendPosition>('top-left')
  const [message, setMessage] = useState<'rejected' | 'noop' | 'moved'>()
  const plan = planLegendMove(keys, from, to)
  const positionLabel = (position: LegendPosition) => t(`inspector.legend.positions.${POSITION_KEYS[position]}`)
  return <section className="inspector-subsection"><h4>{t('inspector.legend.moveTitle')}</h4>
    <div className="legend-move-controls">
      {(['from', 'to'] as const).map(field => <label className="inspector-field" key={field}><span>{t(`inspector.legend.${field}`)}</span>
        <select aria-label={t('inspector.legend.moveAria', { field: t(`inspector.legend.${field}`) })} value={field === 'from' ? from : to} disabled={disabled}
          onChange={event => { (field === 'from' ? setFrom : setTo)(event.target.value as LegendPosition); setMessage(undefined) }}>
          {LEGEND_POSITIONS.map(position => <option value={position} key={position}>{positionLabel(position)}</option>)}
        </select></label>)}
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

export function MultiKeyPropertyEditor({ keys, view, unit, disabled, commit }: {
  keys: readonly Key[]; view: 'geometry' | 'style' | 'switch' | 'legend'; unit: MeasurementUnit; disabled: boolean; commit?: BulkCommit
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
    {view === 'switch' && <BulkSelect label={t('inspector.fields.switchMount')} state={bulkValue(keys.map(key => key.switchMount))}
      options={MOUNTS} allowUnset disabled={locked} commit={value => apply(id => setSwitchMount(id, (value || undefined) as SwitchMount | undefined))} />}
    {view === 'legend' && <><BulkColorField label={t('inspector.selection.summaries.defaultColor')} ariaLabel={t('inspector.legend.defaultColor')} state={bulkValue(keys.map(key => key.legend.defaultColor))}
      disabled={locked} commit={value => apply(id => setLegendDefaultColor(id, value))} />
      <BulkField label={t('inspector.selection.summaries.defaultSize')} ariaLabel={t('inspector.legend.defaultSize')} state={bulkValue(keys.map(key => key.legend.defaultSize))} disabled={locked}
        parse={draft => { const n = parseFiniteDraft(draft); return n === undefined || !Number.isInteger(n) || n < 1 || n > 9
          ? { ok: false, message: 'Use an integer from 1 to 9.' } : { ok: true, value: String(n) } }}
        commit={value => run(bulkLegendSizeOperations(keys, Number(value)))} />
      <p className="settings-help">{t('inspector.fields.legendOverridesHelp')}</p>
      <MoveLegend keys={keys} disabled={locked} commit={run} /></>}
  </section>
}
