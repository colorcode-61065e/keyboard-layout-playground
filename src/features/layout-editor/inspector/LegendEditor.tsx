import { useRef, useState } from 'react'
import type { KeyPropertyOperation, PropertyTransactionStatus } from '../../../core/editor/propertyTransaction'
import type { Key, LegendPosition } from '../../../core/model/layout'
import { ColorField } from './ColorField'
import type { ValidationIssue } from '../../../core/validation/layout'
import { acceptDraft, cancelDraft, createFieldDraft, failDraft, typeInDraft } from './draft'
import { FRONT_LEGEND_POSITIONS, effectiveLegendValues, hasLegendPositionData,
  INITIAL_LEGEND_POSITION, isStandardLegendSize, LEGEND_SIZE_CHOICES,
  legendTextareaKeyIntent, TOP_LEGEND_POSITIONS } from './legendEditorState'
import { clearLegendPosition, setLegendDefaultColor, setLegendDefaultSize, setLegendPositionColor,
  setLegendPositionSize, setLegendText } from './legendOperations'
import { useTranslation } from 'react-i18next'
import '../../../shared/i18n/i18n'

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
  scope: 'default' | 'position'
  value: string | undefined
  fallback: string
  disabled: boolean
  discardOnPositionChange?: React.RefObject<boolean>
  setValue: (value: string | undefined) => PropertyTransactionStatus
}) {
  const { t } = useTranslation()
  const colorLabel = t(scope === 'default' ? 'inspector.legend.defaultColor' : 'inspector.legend.positionColor')
  const modeLabel = t('inspector.legend.colorMode', { scope: t(scope === 'default' ? 'inspector.legend.defaults' : 'inspector.legend.position') })
  return <div className="legend-color-editor"><label className="inspector-field"><span>{colorLabel}</span>
    <select aria-label={modeLabel} value={value === undefined ? 'built-in' : 'custom'} disabled={disabled}
      onChange={event => setValue(event.target.value === 'built-in' ? undefined : fallback)}>
      <option value="built-in">{scope === 'default' ? t('inspector.legend.builtInColor') : t('inspector.legend.useDefault')}</option>
      <option value="custom">{scope === 'default' ? t('inspector.legend.custom') : t('inspector.legend.override')}</option>
    </select></label>
    {value !== undefined && <ColorField label={colorLabel} value={value} disabled={disabled} commit={setValue}>
      <DraftTextarea key={scope + ':' + value} label={colorLabel} formalDisplay={value}
        disabled={disabled} oneLine discardOnPositionChange={discardOnPositionChange} commit={setValue} />
    </ColorField>}
  </div>
}

function SizeEditor({ scope, value, disabled, setValue }: {
  scope: 'default' | 'position'
  value: number | undefined
  disabled: boolean
  setValue: (value: number | undefined) => PropertyTransactionStatus
}) {
  const { t } = useTranslation()
  const standard = isStandardLegendSize(value)
  const selected = value === undefined ? 'unset' : standard ? String(value) : 'custom'
  const label = t(scope === 'default' ? 'inspector.legend.defaultSize' : 'inspector.legend.positionSize')
  return <label className="inspector-field legend-size-field"><span>{label}</span>
    <select aria-label={label} value={selected} disabled={disabled}
      onChange={event => setValue(event.target.value === 'unset' ? undefined : Number(event.target.value))}>
      <option value="unset">{scope === 'default' ? t('inspector.legend.builtInSize') : t('inspector.legend.useDefault')}</option>
      {LEGEND_SIZE_CHOICES.map(size => <option key={size} value={size}>{size}</option>)}
      {value !== undefined && !standard && <option value="custom" disabled>{t('inspector.legend.customValue', { value })}</option>}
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
  const { t } = useTranslation()
  const [position, setPosition] = useState<LegendPosition>(INITIAL_LEGEND_POSITION)
  const positionChanging = useRef(false)
  const legend = keyValue.legend
  const effective = effectiveLegendValues(legend, position)
  const choosePosition = (next: LegendPosition) => {
    setPosition(next)
    queueMicrotask(() => { positionChanging.current = false })
  }
  const picker = (positions: readonly LegendPosition[]) => positions.map(item => {
    const label = t(`inspector.legend.positions.${({
      'top-left': 'topLeft', 'top-center': 'topCenter', 'top-right': 'topRight', 'center-left': 'centerLeft', center: 'center',
      'center-right': 'centerRight', 'bottom-left': 'bottomLeft', 'bottom-center': 'bottomCenter', 'bottom-right': 'bottomRight',
      'front-left': 'frontLeft', 'front-center': 'frontCenter', 'front-right': 'frontRight',
    } as const)[item]}`)
    const hasData = hasLegendPositionData(legend, item)
    return <button type="button" key={item} aria-label={t('inspector.legend.positionAria', { position: label })}
      aria-pressed={position === item} data-has-data={hasData || undefined} disabled={disabled}
      onPointerDown={() => { if (item !== position) positionChanging.current = true }} onClick={() => choosePosition(item)}>
      <span>{item.split('-').map(word => word[0].toUpperCase()).join('')}</span>
      {hasData && <i aria-label={t('inspector.legend.hasData', { position: label })} />}
    </button>
  })
  const run = (operation: KeyPropertyOperation) => commit(operation)
  const selectedPositionLabel = t(`inspector.legend.positions.${({
    'top-left': 'topLeft', 'top-center': 'topCenter', 'top-right': 'topRight', 'center-left': 'centerLeft', center: 'center',
    'center-right': 'centerRight', 'bottom-left': 'bottomLeft', 'bottom-center': 'bottomCenter', 'bottom-right': 'bottomRight',
    'front-left': 'frontLeft', 'front-center': 'frontCenter', 'front-right': 'frontRight',
  } as const)[position]}`)
  return <section className="legend-editor"><h3>{t('inspector.legend.title')}</h3>
    <div className="legend-defaults"><h4>{t('inspector.legend.defaults')}</h4>
      <ColorEditor scope="default" value={legend.defaultColor} fallback="#000000" disabled={disabled}
        setValue={value => run(setLegendDefaultColor(keyValue.id, value))} />
      <SizeEditor scope="default" value={legend.defaultSize} disabled={disabled}
        setValue={value => run(setLegendDefaultSize(keyValue.id, value))} />
    </div>
    <div className="legend-position-editor"><h4>{t('inspector.legend.position')}</h4>
      <div className="legend-position-picker" role="group" aria-label={t('inspector.legend.topPositions')}>{picker(TOP_LEGEND_POSITIONS)}</div>
      <span className="legend-front-label">{t('inspector.legend.front')}</span>
      <div className="legend-position-picker legend-front-picker" role="group" aria-label={t('inspector.legend.frontPositions')}>
        {picker(FRONT_LEGEND_POSITIONS)}</div>
      <strong className="legend-selected-position">{t('inspector.legend.selected', { position: selectedPositionLabel })}</strong>
      <div className="legend-position-fields" key={`${keyValue.id}:${position}`}>
        <DraftTextarea key={`text:${position}:${legend.text[position] ?? ''}`} label={t('inspector.legend.text')}
          formalDisplay={legend.text[position] ?? ''} disabled={disabled}
          discardOnPositionChange={positionChanging} commit={value => run(setLegendText(keyValue.id, position, value))} />
        {legend.text[position]?.includes('\n') && <small className="legend-info">{t('inspector.legend.multilineHelp')}</small>}
        <ColorEditor scope="position" value={legend.colors[position]} fallback={effective.color} disabled={disabled}
          discardOnPositionChange={positionChanging}
          setValue={value => run(setLegendPositionColor(keyValue.id, position, value))} />
        <SizeEditor scope="position" value={legend.sizes[position]} disabled={disabled}
          setValue={value => run(setLegendPositionSize(keyValue.id, position, value))} />
        <dl className="legend-effective-values"><div><dt>{t('inspector.legend.effectiveColor')}</dt><dd>{effective.color}</dd></div>
          <div><dt>{t('inspector.legend.effectiveSize')}</dt><dd>{effective.size}</dd></div></dl>
        {legend.kleHtml?.[position] !== undefined && <span className="legend-kle-html-badge">{t('inspector.legend.klePreserved')}</span>}
        <button className="legend-clear-position" type="button" disabled={disabled || !hasLegendPositionData(legend, position)}
          onClick={() => run(clearLegendPosition(keyValue.id, position))}>{t('inspector.legend.clearPosition')}</button>
      </div>
    </div>
    <LegendIssues issues={issues} />
  </section>
}
