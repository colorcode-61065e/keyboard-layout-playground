import { ColorField } from './ColorField'
import { useState } from 'react'
import type { Key, LegendPosition, MeasurementUnit, StandardKeycapProfile, SwitchMount } from '../../../core/model/layout'
import { LEGEND_POSITIONS } from '../../../core/model/layout'
import type { KeyPropertyOperation, PropertyTransactionStatus } from '../../../core/editor/propertyTransaction'
import { DraftTextField } from './DraftFields'
import { formatMeasurement, parseFiniteDraft, parseMeasurement } from './measurement'
import { bulkLegendSizeOperations, bulkColorKind, bulkGeometryValue, bulkLabel, bulkValue, forSelectedKeys, planLegendMove } from './bulkProperties'
import type { BulkValue } from './bulkProperties'
import { setJewelColor, setPrimarySize, setProfile, setStandardColor, setSwitchMount } from './keyPropertyOperations'
import { setLegendDefaultColor } from './legendOperations'

const PROFILES: readonly (StandardKeycapProfile | 'JEWEL')[] = ['SA', 'DSA', 'DCS', 'OEM', 'CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK', 'JEWEL']
const MOUNTS: readonly SwitchMount[] = ['mx', 'choc-v1', 'choc-v2', 'alps', 'other']
export type BulkCommit = (operations: readonly KeyPropertyOperation[]) => PropertyTransactionStatus

type FieldProps = { label: string; ariaLabel?: string; state: BulkValue<string | number>; disabled: boolean
  commit: (value: string) => PropertyTransactionStatus; format?: (value: string | number) => string
  parse?: (value: string) => { ok: true; value: string } | { ok: false; message: string }; blur?: boolean }
function BulkField({ label, ariaLabel, state, disabled, commit, format = String, parse, blur = false }: FieldProps) {
  const display = state.kind === 'same' ? format(state.value) : ''
  return <div className="bulk-property-field"><DraftTextField key={JSON.stringify([label, state, disabled])}
    label={label} ariaLabel={ariaLabel} formalDisplay={display} placeholder={bulkLabel(state)} disabled={disabled || state.kind === 'not-applicable'}
    parse={parse} commit={commit} applyLabel={blur ? undefined : 'Apply ' + label} /></div>
}
function BulkColorField({ label, ariaLabel, state, disabled, commit }: FieldProps) {
  return <ColorField label={label} ariaLabel={ariaLabel}
    value={state.kind === 'same' ? String(state.value) : undefined}
    stateLabel={state.kind === 'same' ? undefined : state.kind === 'mixed' ? 'Mixed' : state.kind === 'unset' ? 'Unset' : 'Not applicable'}
    disabled={disabled || state.kind === 'not-applicable'} commit={commit} applyLabel={'Apply ' + label} />
}
function BulkSelect({ label, state, disabled, options, commit, allowUnset = false }: {
  label: string; state: BulkValue<string>; disabled: boolean; options: readonly string[]; allowUnset?: boolean
  commit: (value: string) => PropertyTransactionStatus
}) {
  const [error, setError] = useState(false)
  return <label className="inspector-field"><span>{label}</span><select aria-label={label} disabled={disabled}
    value={state.kind === 'same' ? state.value : state.kind === 'unset' ? '' : '__mixed'}
    onChange={event => setError(commit(event.target.value) === 'rejected')}>
    {state.kind === 'mixed' && <option value="__mixed" disabled>Mixed</option>}
    {allowUnset && <option value="">Unset</option>}
    {options.map(option => <option key={option} value={option}>{option}</option>)}
  </select>{error && <small role="alert">This change cannot be committed.</small>}</label>
}
const positionLabel = (position: LegendPosition) => position.split('-').map(word => word[0].toUpperCase() + word.slice(1)).join(' ')
function MoveLegend({ keys, disabled, commit }: { keys: readonly Key[]; disabled: boolean; commit: BulkCommit }) {
  const [from, setFrom] = useState<LegendPosition>('center')
  const [to, setTo] = useState<LegendPosition>('top-left')
  const [message, setMessage] = useState('')
  const plan = planLegendMove(keys, from, to)
  return <section className="inspector-subsection"><h4>Move Legend</h4>
    {(['From', 'To'] as const).map(label => <label className="inspector-field" key={label}><span>{label}</span>
      <select aria-label={'Move Legend ' + label} value={label === 'From' ? from : to} disabled={disabled}
        onChange={event => { (label === 'From' ? setFrom : setTo)(event.target.value as LegendPosition); setMessage('') }}>
        {LEGEND_POSITIONS.map(position => <option value={position} key={position}>{positionLabel(position)}</option>)}
      </select></label>)}
    {plan.collisionKeyIds.length > 0 && <p role="alert">{plan.collisionKeyIds.length} selected keys already contain data at {positionLabel(to)}. Nothing will be moved.</p>}
    <button type="button" disabled={disabled || plan.collisionKeyIds.length > 0} onClick={() => {
      const status = commit(plan.operations)
      setMessage(status === 'rejected' ? 'This move cannot be committed.' : status === 'noop' ? 'No changes.' : 'Legend slots moved.')
    }}>Move</button>
    <p className="settings-help">Moves text, position color, size and preserved KLE HTML together. Key defaults stay unchanged.</p>
    {message && <p role="status">{message}</p>}
  </section>
}

export function MultiKeyPropertyEditor({ keys, view, unit, disabled, commit }: {
  keys: readonly Key[]; view: 'geometry' | 'style' | 'switch' | 'legend'; unit: MeasurementUnit; disabled: boolean; commit?: BulkCommit
}) {
  const locked = disabled || !commit
  const run: BulkCommit = commit ?? (() => 'rejected')
  const apply = (make: (id: string) => KeyPropertyOperation) => run(forSelectedKeys(keys, make))
  const kind = bulkColorKind(keys)
  return <section className="multi-key-property-editor"><h3>{view[0].toUpperCase() + view.slice(1)} · {keys.length} keys</h3>
    <p className="settings-help">Only the field you edit is applied to all selected keys.</p>
    {view === 'geometry' && <>{(['width', 'height'] as const).map(field => <BulkField key={field}
      label={(field === 'width' ? 'Width' : 'Height') + ' (' + unit + ')'} state={bulkGeometryValue(keys, field)}
      format={value => formatMeasurement(Number(value), unit)} disabled={locked} blur parse={draft => {
        const parsed = parseMeasurement(draft, unit)
        return !parsed.ok ? parsed : parsed.valueU <= 0 ? { ok: false, message: 'Use a value greater than 0.' }
          : { ok: true, value: String(parsed.valueU) }
      }} commit={value => apply(id => setPrimarySize(id, field, Number(value)))} />)}
      <p className="settings-help">Primary size only. Position, rotation and Secondary geometry are kept.</p></>}
    {view === 'style' && <><BulkSelect label="Profile" state={bulkValue(keys.map(key => key.keycapStyle.profile))}
      options={PROFILES} disabled={locked} commit={value => apply(id => setProfile(id, value as StandardKeycapProfile | 'JEWEL'))} />
      {kind === 'mixed' ? <><BulkColorField label="Color" state={{ kind: 'not-applicable', reason: 'Mixed profile types' }} disabled commit={() => 'rejected'} />
        <p className="settings-help">Mixed profile types. Unify Profile before editing colors.</p></>
        : kind === 'standard' ? <BulkColorField label="Color" state={bulkValue(keys.map(key => key.keycapStyle.color))} disabled={locked}
          commit={value => apply(id => setStandardColor(id, value))} />
          : (['baseColor', 'stoneColor'] as const).map(field => <BulkColorField key={field} label={field === 'baseColor' ? 'Base Color' : 'Stone Color'}
            state={bulkValue(keys.map(key => key.keycapStyle[field]))} disabled={locked} commit={value => apply(id => setJewelColor(id, field, value))} />)}
    </>}
    {view === 'switch' && <BulkSelect label="Switch Mount" state={bulkValue(keys.map(key => key.switchMount))}
      options={MOUNTS} allowUnset disabled={locked} commit={value => apply(id => setSwitchMount(id, (value || undefined) as SwitchMount | undefined))} />}
    {view === 'legend' && <><BulkColorField label="Default Color" ariaLabel="Default Legend Color" state={bulkValue(keys.map(key => key.legend.defaultColor))}
      disabled={locked} commit={value => apply(id => setLegendDefaultColor(id, value))} />
      <BulkField label="Default Size" ariaLabel="Default Legend Size" state={bulkValue(keys.map(key => key.legend.defaultSize))} disabled={locked}
        parse={draft => { const n = parseFiniteDraft(draft); return n === undefined || !Number.isInteger(n) || n < 1 || n > 9
          ? { ok: false, message: 'Use an integer from 1 to 9.' } : { ok: true, value: String(n) } }}
        commit={value => run(bulkLegendSizeOperations(keys, Number(value)))} />
      <p className="settings-help">Position color and size overrides are kept.</p>
      <MoveLegend keys={keys} disabled={locked} commit={run} /></>}
  </section>
}
