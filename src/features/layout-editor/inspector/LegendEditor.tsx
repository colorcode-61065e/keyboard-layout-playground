import { useId, useRef, useState } from 'react'
import type { KeyPropertyOperation, PropertyTransactionStatus } from '../../../core/editor/propertyTransaction'
import type { Key, LegendPosition } from '../../../core/model/layout'
import { ColorField } from './ColorField'
import type { ValidationIssue } from '../../../core/validation/layout'
import { acceptDraft, cancelDraft, createFieldDraft, failDraft, hasEditToCancel, typeInDraft } from './draft'
import { FRONT_LEGEND_POSITIONS, effectiveLegendValues, hasLegendPositionData,
  INITIAL_LEGEND_POSITION, LEGEND_SIZE_CHOICES,
  legendTextareaKeyIntent, TOP_LEGEND_POSITIONS } from './legendEditorState'
import { clearLegendPosition, setLegendDefaultColor, setLegendDefaultSize, setLegendPositionColor,
  setLegendPositionSize, setLegendText } from './legendOperations'
import { useTranslation } from 'react-i18next'
import { Slider } from '../../../shared/ui/Slider'
import { ChoiceGroup } from '../../../shared/ui/ChoiceGroup'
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
        else if (intent === 'discard' && hasEditToCancel(state)) { event.preventDefault(); setState(cancelDraft(state)) }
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
  // Built-in (or the key's default) or a colour of its own; the colour field shows only for the latter.
  return <div className="legend-color-editor">
    <ChoiceGroup variant="segment" label={colorLabel} value={value === undefined ? 'built-in' : 'custom'} disabled={disabled}
      options={[
        { value: 'built-in', label: scope === 'default' ? t('inspector.legend.builtIn') : t('inspector.legend.useDefault'), ariaLabel: modeLabel + ': ' + (scope === 'default' ? t('inspector.legend.builtIn') : t('inspector.legend.useDefault')) },
        { value: 'custom', label: scope === 'default' ? t('inspector.legend.custom') : t('inspector.legend.override'), ariaLabel: modeLabel + ': ' + (scope === 'default' ? t('inspector.legend.custom') : t('inspector.legend.override')) },
      ]}
      onChange={next => setValue(next === 'built-in' ? undefined : fallback)} />
    {value !== undefined && <ColorField label={colorLabel} value={value} disabled={disabled} commit={setValue}>
      <DraftTextarea key={scope + ':' + value} label={colorLabel} formalDisplay={value}
        disabled={disabled} oneLine discardOnPositionChange={discardOnPositionChange} commit={setValue} />
    </ColorField>}
  </div>
}

const BUILT_IN_LEGEND_SIZE = 3

/**
 * A 1–9 slider with a mark at each size. Unset, it shows a hollow thumb at the size that applies instead
 * (the key's default, or the built-in 3) and no colour on the line; moving it sets the size, and a button in
 * its heading row unsets it again. A size off the steps (3.5, 12) from an import is shown as it is and kept
 * until the slider is moved.
 */
function SizeEditor({ scope, value, inherited, disabled, setValue, preview }: {
  scope: 'default' | 'position'
  value: number | undefined
  inherited: number
  disabled: boolean
  setValue: (value: number | undefined) => PropertyTransactionStatus
  preview: (value: number | undefined) => void
}) {
  const { t } = useTranslation()
  const labelId = useId()
  const label = t(scope === 'default' ? 'inspector.legend.defaultSize' : 'inspector.legend.positionSize')
  const shown = value === undefined
    ? scope === 'default' ? t('inspector.legend.builtInSize') : t('inspector.legend.useDefaultValue', { value: inherited })
    : String(value)
  return <div className="inspector-field legend-size-field">
    <div className="inspector-slider-heading">
      <span id={labelId}>{label}</span>
      <output className="inspector-slider-value" aria-hidden="true" data-inherited={value === undefined || undefined}>{shown}</output>
      {value !== undefined && <button type="button" className="inspector-slider-unset" disabled={disabled}
        onClick={() => setValue(undefined)}>{t(scope === 'default' ? 'inspector.legend.useBuiltIn' : 'inspector.legend.useDefault')}</button>}
    </div>
    <Slider label={label} min={LEGEND_SIZE_CHOICES[0]} max={LEGEND_SIZE_CHOICES[LEGEND_SIZE_CHOICES.length - 1]} step={1}
      value={value ?? inherited} inherited={value === undefined} ticks disabled={disabled}
      valueText={number => number === undefined || (value === undefined && number === inherited) ? shown : String(number)}
      onInput={number => preview(number)} onCancel={() => preview(undefined)} onCommit={number => setValue(number)} />
    <div className="inspector-slider-scale" aria-hidden="true">
      <span>{LEGEND_SIZE_CHOICES[0]}</span><span>{LEGEND_SIZE_CHOICES[LEGEND_SIZE_CHOICES.length - 1]}</span></div>
  </div>
}

function LegendIssues({ issues }: { issues: readonly ValidationIssue[] }) {
  if (issues.length === 0) return null
  return <ul className="inspector-issues">{issues.map((issue, index) => <li key={`${issue.path}:${index}`}>
    <span aria-hidden="true">⚠</span> {issue.message}</li>)}</ul>
}

export function LegendEditor({ keyValue, issues, disabled, commit, preview = () => {} }: {
  keyValue: Key
  issues: readonly ValidationIssue[]
  disabled: boolean
  commit: Commit
  /** Shows a size being dragged on the canvas; `undefined` stops it. */
  preview?: (operation: KeyPropertyOperation | undefined) => void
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
      <SizeEditor scope="default" value={legend.defaultSize} inherited={BUILT_IN_LEGEND_SIZE} disabled={disabled}
        setValue={value => run(setLegendDefaultSize(keyValue.id, value))}
        preview={value => preview(value === undefined ? undefined : setLegendDefaultSize(keyValue.id, value))} />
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
        <SizeEditor scope="position" value={legend.sizes[position]} inherited={effectiveLegendValues({ ...legend, sizes: {} }, position).size}
          disabled={disabled} setValue={value => run(setLegendPositionSize(keyValue.id, position, value))}
          preview={value => preview(value === undefined ? undefined : setLegendPositionSize(keyValue.id, position, value))} />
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
