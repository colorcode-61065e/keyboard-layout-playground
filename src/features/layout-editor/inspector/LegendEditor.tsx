import { useRef, useState } from 'react'
import type { KeyPropertyOperation, PropertyTransactionStatus } from '../../../core/editor/propertyTransaction'
import type { Key, LegendPosition } from '../../../core/model/layout'
import { isCanonicalColor } from '../../../core/validation/layout'
import type { ValidationIssue } from '../../../core/validation/layout'
import { acceptDraft, cancelDraft, createFieldDraft, failDraft, typeInDraft } from './draft'
import { FRONT_LEGEND_POSITIONS, effectiveLegendValues, hasLegendPositionData,
  INITIAL_LEGEND_POSITION, isStandardLegendSize, LEGEND_POSITION_LABELS, LEGEND_SIZE_CHOICES,
  legendTextareaKeyIntent, TOP_LEGEND_POSITIONS } from './legendEditorState'
import { clearLegendPosition, setLegendDefaultColor, setLegendDefaultSize, setLegendPositionColor,
  setLegendPositionSize, setLegendText } from './legendOperations'

type Commit = (operation: KeyPropertyOperation) => PropertyTransactionStatus

function DraftTextarea({ label, formalDisplay, disabled, oneLine = false, discardOnPositionChange, commit }: {
  label: string
  formalDisplay: string
  disabled: boolean
  oneLine?: boolean
  discardOnPositionChange?: React.RefObject<boolean>
  commit: (value: string) => PropertyTransactionStatus
}) {
  const [state, setState] = useState(() => createFieldDraft(formalDisplay))
  const attempt = (discardForPositionChange = false) => {
    if (!state.dirty || disabled || discardForPositionChange || discardOnPositionChange?.current) return
    const status = commit(state.value)
    if (status === 'rejected') setState(failDraft(state, 'This value cannot be committed.'))
    else setState(status === 'noop' ? createFieldDraft(formalDisplay) : acceptDraft(state))
  }
  return <label className={`inspector-field inspector-textarea-field${oneLine ? ' inspector-raw-text-field' : ''}`}>
    <span>{label}</span><textarea aria-label={label} rows={oneLine ? 1 : 4} wrap="off" value={state.value}
      disabled={disabled} aria-invalid={!!state.error || undefined}
      onChange={event => setState(typeInDraft(state, event.target.value))}
      onBlur={event => attempt(!!discardOnPositionChange && event.relatedTarget instanceof Element
        && !!event.relatedTarget.closest('.legend-position-picker'))}
      onKeyDown={event => {
        const intent = legendTextareaKeyIntent(event.key, event.ctrlKey, event.metaKey)
        if (intent === 'commit') { event.preventDefault(); attempt() }
        else if (intent === 'discard') { event.preventDefault(); setState(cancelDraft(state)) }
      }} />
    {state.error && <small className="inspector-field-error">{state.error}</small>}
  </label>
}

function ColorEditor({ scope, value, fallback, disabled, discardOnPositionChange, setValue }: {
  scope: 'Default' | 'Position'
  value: string | undefined
  fallback: string
  disabled: boolean
  discardOnPositionChange?: React.RefObject<boolean>
  setValue: (value: string | undefined) => PropertyTransactionStatus
}) {
  const modeLabel = `${scope} Legend Color mode`
  return <div className="legend-color-editor"><label className="inspector-field"><span>{scope} Color</span>
    <select aria-label={modeLabel} value={value === undefined ? 'built-in' : 'custom'} disabled={disabled}
      onChange={event => setValue(event.target.value === 'built-in' ? undefined : fallback)}>
      <option value="built-in">{scope === 'Default' ? 'Built-in (#000000)' : 'Use default'}</option>
      <option value="custom">{scope === 'Default' ? 'Custom' : 'Override'}</option>
    </select></label>
    {value !== undefined && <div className="inspector-color-field">
      <DraftTextarea key={`${scope}:${value}`} label={`${scope} Legend Color`} formalDisplay={value}
        disabled={disabled} oneLine discardOnPositionChange={discardOnPositionChange} commit={setValue} />
      {isCanonicalColor(value) && <input className="inspector-color-picker" type="color"
        aria-label={`${scope} Legend Color picker`} value={value.toLowerCase()} disabled={disabled}
        onChange={event => setValue(event.target.value.toUpperCase())} />}
    </div>}
  </div>
}

function SizeEditor({ scope, value, disabled, setValue }: {
  scope: 'Default' | 'Position'
  value: number | undefined
  disabled: boolean
  setValue: (value: number | undefined) => PropertyTransactionStatus
}) {
  const standard = isStandardLegendSize(value)
  const selected = value === undefined ? 'unset' : standard ? String(value) : 'custom'
  return <label className="inspector-field legend-size-field"><span>{scope} Size</span>
    <select aria-label={`${scope} Legend Size`} value={selected} disabled={disabled}
      onChange={event => setValue(event.target.value === 'unset' ? undefined : Number(event.target.value))}>
      <option value="unset">{scope === 'Default' ? 'Built-in (3)' : 'Use default'}</option>
      {LEGEND_SIZE_CHOICES.map(size => <option key={size} value={size}>{size}</option>)}
      {value !== undefined && !standard && <option value="custom" disabled>Current custom value: {String(value)}</option>}
    </select>
  </label>
}

function LegendIssues({ issues }: { issues: readonly ValidationIssue[] }) {
  if (issues.length === 0) return null
  return <ul className="inspector-issues">{issues.map((issue, index) => <li key={`${issue.path}:${index}`}>
    <span aria-hidden="true">⚠</span> {issue.message}</li>)}</ul>
}

export function LegendEditor({ keyValue, issues, disabled, commit }: {
  keyValue: Key
  issues: readonly ValidationIssue[]
  disabled: boolean
  commit: Commit
}) {
  const [position, setPosition] = useState<LegendPosition>(INITIAL_LEGEND_POSITION)
  const positionChanging = useRef(false)
  const legend = keyValue.legend
  const effective = effectiveLegendValues(legend, position)
  const choosePosition = (next: LegendPosition) => {
    setPosition(next)
    queueMicrotask(() => { positionChanging.current = false })
  }
  const picker = (positions: readonly LegendPosition[]) => positions.map(item => {
    const label = LEGEND_POSITION_LABELS[item]
    const hasData = hasLegendPositionData(legend, item)
    return <button type="button" key={item} aria-label={`Legend position ${label}`}
      aria-pressed={position === item} data-has-data={hasData || undefined} disabled={disabled}
      onPointerDown={() => { if (item !== position) positionChanging.current = true }} onClick={() => choosePosition(item)}>
      <span>{item.split('-').map(word => word[0].toUpperCase()).join('')}</span>
      {hasData && <i aria-label={`${label} has data`} />}
    </button>
  })
  const run = (operation: KeyPropertyOperation) => commit(operation)
  return <section className="legend-editor"><h3>Legend</h3>
    <div className="legend-defaults"><h4>Defaults</h4>
      <ColorEditor scope="Default" value={legend.defaultColor} fallback="#000000" disabled={disabled}
        setValue={value => run(setLegendDefaultColor(keyValue.id, value))} />
      <SizeEditor scope="Default" value={legend.defaultSize} disabled={disabled}
        setValue={value => run(setLegendDefaultSize(keyValue.id, value))} />
    </div>
    <div className="legend-position-editor"><h4>Position</h4>
      <div className="legend-position-picker" role="group" aria-label="Top legend positions">{picker(TOP_LEGEND_POSITIONS)}</div>
      <span className="legend-front-label">Front</span>
      <div className="legend-position-picker legend-front-picker" role="group" aria-label="Front legend positions">
        {picker(FRONT_LEGEND_POSITIONS)}</div>
      <strong className="legend-selected-position">Selected: {LEGEND_POSITION_LABELS[position]}</strong>
      <div className="legend-position-fields" key={`${keyValue.id}:${position}`}>
        <DraftTextarea key={`text:${position}:${legend.text[position] ?? ''}`} label="Legend Text"
          formalDisplay={legend.text[position] ?? ''} disabled={disabled}
          discardOnPositionChange={positionChanging} commit={value => run(setLegendText(keyValue.id, position, value))} />
        {legend.text[position]?.includes('\n') && <small className="legend-info">Multiline legend may not be representable in KLE.</small>}
        <ColorEditor scope="Position" value={legend.colors[position]} fallback={effective.color} disabled={disabled}
          discardOnPositionChange={positionChanging}
          setValue={value => run(setLegendPositionColor(keyValue.id, position, value))} />
        <SizeEditor scope="Position" value={legend.sizes[position]} disabled={disabled}
          setValue={value => run(setLegendPositionSize(keyValue.id, position, value))} />
        <dl className="legend-effective-values"><div><dt>Effective Color</dt><dd>{effective.color}</dd></div>
          <div><dt>Effective Size</dt><dd>{effective.size}</dd></div></dl>
        {legend.kleHtml?.[position] !== undefined && <span className="legend-kle-html-badge">KLE HTML preserved</span>}
        <button className="legend-clear-position" type="button" disabled={disabled || !hasLegendPositionData(legend, position)}
          onClick={() => run(clearLegendPosition(keyValue.id, position))}>Clear position</button>
      </div>
    </div>
    <LegendIssues issues={issues} />
  </section>
}
