import { useId, useRef, useState } from 'react'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { Anchor } from '../../../core/geometry/rect'
import type { KeyboardLayout } from '../../../core/model/layout'
import { parseNumericRotationInput } from './numericRotation'
import type { TransformMode } from './types'
import { useTranslation } from 'react-i18next'
import '../../../shared/i18n/i18n'
import { HudIconButton } from '../viewport/HudIcon'
import { StudioIcon } from '../../../shared/ui/StudioIcon'

const ANCHORS: readonly Anchor[] = [
  'top-left', 'top-center', 'top-right',
  'center-left', 'center', 'center-right',
  'bottom-left', 'bottom-center', 'bottom-right',
]

export function HistoryHudControls({ interactionActive, canUndo, canRedo, undo, redo }: {
  interactionActive: boolean
  canUndo: boolean
  canRedo: boolean
  undo: () => void
  redo: () => void
}) {
  const { t } = useTranslation()
  return <div className="history-controls hud-cluster" role="group" aria-label={t('transform.history')}>
    <HudIconButton label={t('transform.undo')} icon="undo" disabled={interactionActive || !canUndo} onClick={undo}/>
    <HudIconButton label={t('transform.redo')} icon="redo" disabled={interactionActive || !canRedo} onClick={redo}/>
  </div>
}

/**
 * `hud` is the PC layout, with the fine controls opened by a text toggle and closed with the selection.
 * `phone` puts the mode switch and an icon toggle on one floating row, with the fine controls in a card
 * below; whether they are open belongs to the caller (`fineOpen`), so they can stay open across selections.
 */
export function TransformHudControls({ layout, selection, mode, anchor, interactionActive,
  setMode, setAnchor, applyNumericResize, applyNumericRotation, variant = 'hud', fineOpen: phoneFineOpen = false,
  onFineOpenChange }: {
  variant?: 'hud' | 'phone'
  fineOpen?: boolean
  onFineOpenChange?: (open: boolean) => void
  layout: KeyboardLayout
  selection: SelectionState
  mode: TransformMode
  anchor: Anchor
  interactionActive: boolean
  setMode: (mode: TransformMode) => void
  setAnchor: (anchor: Anchor) => void
  applyNumericResize: (values: { width?: number; height?: number }) => boolean
  applyNumericRotation: (deltaDegrees: number) => boolean
}) {
  const { t } = useTranslation()
  const panelId = useId()
  const toggleRef = useRef<HTMLButtonElement>(null)
  const selectionKey = JSON.stringify(selection.selectedKeyIds)
  const [fineState, setFineState] = useState({ selectionKey, open: false })
  if (fineState.selectionKey !== selectionKey) setFineState({ selectionKey, open: false })
  const fineOpen = fineState.selectionKey === selectionKey && fineState.open
  const selectedKey = selection.selectedKeyIds.length === 1
    ? layout.keys.find(key => key.id === selection.selectedKeyIds[0]) : undefined
  const count = selection.selectedKeyIds.length
  const rotationMode = mode !== 'resize'
  if (count === 0) return null
  const phone = variant === 'phone'
  const modeControls = <>
    {count === 1 && <div className="transform-mode-controls" role="group" aria-label={t('transform.mode')}>
      <button type="button" aria-pressed={mode === 'resize'} disabled={interactionActive}
        onClick={() => setMode('resize')}>{t('transform.resize')}</button>
      <button type="button" aria-pressed={mode === 'rotate-individual'} disabled={interactionActive}
        onClick={() => setMode('rotate-individual')}>{t('transform.rotate')}</button>
    </div>}
    {count > 1 && <div className="transform-mode-controls" role="group" aria-label={t('transform.mode')}>
      <button type="button" aria-label={t('transform.rotateIndividualAria')} aria-pressed={mode === 'rotate-individual'} disabled={interactionActive}
        onClick={() => setMode('rotate-individual')}>
        <span className="transform-mode-label-full">{t('transform.rotateIndividual')}</span>
        <span className="transform-mode-label-compact" aria-hidden="true"><span>{t('transform.rotateIndividualCompactLine1')}</span><span>{t('transform.rotateIndividualCompactLine2')}</span></span>
      </button>
      <button type="button" aria-label={t('transform.rotateSelection')} aria-pressed={mode === 'rotate-selection'} disabled={interactionActive}
        onClick={() => setMode('rotate-selection')}>
        <span className="transform-mode-label-full">{t('transform.rotateSelection')}</span>
        <span className="transform-mode-label-compact" aria-hidden="true"><span>{t('transform.rotateSelectionCompactLine1')}</span><span>{t('transform.rotateSelectionCompactLine2')}</span></span>
      </button>
    </div>}
  </>
  const anchorPicker = <div className="anchor-picker">{ANCHORS.map(item => <button key={item} type="button"
    aria-label={t('transform.anchorValue', { anchor: item })} aria-pressed={anchor === item}
    disabled={interactionActive} onClick={() => setAnchor(item)}><span aria-hidden="true" /></button>)}</div>
  if (phone) return <div className="hud-transform hud-cluster hud-transform-phone" data-selection-kind={count === 1 ? 'single' : 'multi'}
    role="group" aria-label={t('transform.controls')}>
    <div className="hud-transform-bar">
      <div className="hud-transform-row">{modeControls}</div>
      <div className="hud-fine-toggle-card">
        <button type="button" className="hud-fine-toggle-phone" aria-label={t('transform.fineControls')} aria-pressed={phoneFineOpen}
          aria-controls={phoneFineOpen ? panelId : undefined} disabled={interactionActive}
          onClick={() => onFineOpenChange?.(!phoneFineOpen)}><StudioIcon name="sliders" /></button>
      </div>
    </div>
    {phoneFineOpen && <div id={panelId} className="hud-fine-panel-phone" role="group" aria-label={t('transform.fineControls')}
      data-fine-content={rotationMode ? 'rotate' : 'resize'}>
      {rotationMode && <>
        <div className="rotation-anchor-control" role="group" aria-label={t('transform.anchor')}>
          <span className="phone-fine-label" aria-hidden="true">{t('transform.pivot')}</span>
          {anchorPicker}
        </div>
        <NumericRotationControls key={`${selectionKey}:${mode}`} variant="phone"
          interactionActive={interactionActive} applyNumericRotation={applyNumericRotation} />
      </>}
      {selectedKey && mode === 'resize' && <NumericResizeControls variant="phone"
        key={`${selectedKey.id}:${selectedKey.shape.primary.width}:${selectedKey.shape.primary.height}`}
        initialWidth={selectedKey.shape.primary.width} initialHeight={selectedKey.shape.primary.height}
        interactionActive={interactionActive} applyNumericResize={applyNumericResize} />}
    </div>}
  </div>
  return <div className="hud-transform hud-cluster" data-selection-kind={count === 1 ? 'single' : 'multi'} role="group" aria-label={t('transform.controls')}>
    {modeControls}
    <button ref={toggleRef} type="button" className="hud-fine-toggle" aria-expanded={fineOpen} aria-controls={panelId}
      disabled={interactionActive} onClick={() => setFineState({ selectionKey, open: !fineOpen })}>{t('transform.fineControls')}</button>
    <div id={panelId} className="hud-fine-panel" role="group" aria-label={t('transform.fineControls')} hidden={!fineOpen}>
    {fineOpen && <>
      <button type="button" className="hud-fine-close" aria-label={t('transform.closeFineControls')}
        onClick={() => { setFineState({ selectionKey, open: false }); toggleRef.current?.focus() }}><StudioIcon name="close" /></button>
    {rotationMode && <div className="rotation-anchor-control" role="group" aria-label={t('transform.anchor')}>
      <span>{t('transform.pivot')}</span>
      {anchorPicker}
    </div>}
    {rotationMode && <NumericRotationControls
      key={`${selectionKey}:${mode}`}
      interactionActive={interactionActive}
      applyNumericRotation={applyNumericRotation}
    />}
    {selectedKey && mode === 'resize' && <NumericResizeControls
      key={`${selectedKey.id}:${selectedKey.shape.primary.width}:${selectedKey.shape.primary.height}`}
      initialWidth={selectedKey.shape.primary.width}
      initialHeight={selectedKey.shape.primary.height}
      interactionActive={interactionActive}
      applyNumericResize={applyNumericResize}
    />}
    </>}
    </div>
  </div>
}

function NumericRotationControls({ interactionActive, applyNumericRotation, variant = 'hud' }: {
  variant?: 'hud' | 'phone'
  interactionActive: boolean
  applyNumericRotation: (deltaDegrees: number) => boolean
}) {
  const { t } = useTranslation()
  const [value, setValue] = useState('0')
  const delta = parseNumericRotationInput(value)
  const apply = () => {
    if (delta === undefined) return
    if (applyNumericRotation(delta)) setValue('0')
  }
  const keydown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      apply()
    }
  }
  const invalid = delta === undefined
  if (variant === 'phone') return <div className="numeric-rotation-controls numeric-controls-phone" role="group" aria-label={t('transform.relative')}>
    <div className="numeric-rotation-row">
      <PhoneNumberField label={t('transform.rotateBy')} unit="°">
        <input aria-label={t('transform.rotateByAria')} inputMode="decimal" value={value}
          aria-invalid={invalid || undefined} disabled={interactionActive}
          onChange={event => setValue(event.target.value)} onKeyDown={keydown} /></PhoneNumberField>
      <button type="button" className="phone-fine-apply" disabled={interactionActive || invalid} onClick={apply}>{t('transform.apply')}</button>
    </div>
    {invalid && <output className="numeric-rotation-error">{t('transform.rotationError')}</output>}
  </div>
  return <div className="numeric-rotation-controls" role="group" aria-label={t('transform.relative')}>
    <div className="numeric-rotation-row">
      <label>{t('transform.rotateBy')} <input aria-label={t('transform.rotateByAria')} inputMode="decimal" value={value}
        aria-invalid={invalid || undefined} disabled={interactionActive}
        onChange={event => setValue(event.target.value)} onKeyDown={keydown} /></label>
      <span aria-hidden="true">deg</span>
      <button type="button" disabled={interactionActive || invalid} onClick={apply}>{t('transform.apply')}</button>
    </div>
    {invalid && <output className="numeric-rotation-error">{t('transform.rotationError')}</output>}
  </div>
}

function NumericResizeControls({ initialWidth, initialHeight, interactionActive, applyNumericResize, variant = 'hud' }: {
  variant?: 'hud' | 'phone'
  initialWidth: number
  initialHeight: number
  interactionActive: boolean
  applyNumericResize: (values: { width?: number; height?: number }) => boolean
}) {
  const { t } = useTranslation()
  const [width, setWidth] = useState(String(initialWidth))
  const [height, setHeight] = useState(String(initialHeight))
  const [invalid, setInvalid] = useState(false)
  const apply = () => {
    const nextWidth = Number(width)
    const nextHeight = Number(height)
    const valid = Number.isFinite(nextWidth) && Number.isFinite(nextHeight) && nextWidth > 0 && nextHeight > 0
    setInvalid(!valid)
    if (valid) applyNumericResize({ width: nextWidth, height: nextHeight })
  }
  const keydown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      apply()
    }
  }
  if (variant === 'phone') return <div className="numeric-resize-controls numeric-controls-phone" role="group" aria-label={t('transform.primarySize')}>
    <PhoneNumberField label={t('inspector.fields.width')} unit="u">
      <input aria-label={t('transform.primaryWidth')} inputMode="decimal" value={width}
        aria-invalid={invalid || undefined} disabled={interactionActive}
        onChange={event => { setWidth(event.target.value); setInvalid(false) }} onKeyDown={keydown} /></PhoneNumberField>
    <PhoneNumberField label={t('inspector.fields.height')} unit="u">
      <input aria-label={t('transform.primaryHeight')} inputMode="decimal" value={height}
        aria-invalid={invalid || undefined} disabled={interactionActive}
        onChange={event => { setHeight(event.target.value); setInvalid(false) }} onKeyDown={keydown} /></PhoneNumberField>
    <button type="button" className="phone-fine-apply" disabled={interactionActive} onClick={apply}>{t('transform.apply')}</button>
    {invalid && <output className="numeric-resize-error">{t('transform.resizeError')}</output>}
  </div>
  return <div className="numeric-resize-controls" role="group" aria-label={t('transform.primarySize')}>
    <label>W <input aria-label={t('transform.primaryWidth')} inputMode="decimal" value={width}
      aria-invalid={invalid || undefined} disabled={interactionActive}
      onChange={event => { setWidth(event.target.value); setInvalid(false) }} onKeyDown={keydown} /></label>
    <label>H <input aria-label={t('transform.primaryHeight')} inputMode="decimal" value={height}
      aria-invalid={invalid || undefined} disabled={interactionActive}
      onChange={event => { setHeight(event.target.value); setInvalid(false) }} onKeyDown={keydown} /></label>
    <span aria-hidden="true">u</span>
    <button type="button" disabled={interactionActive} onClick={apply}>{t('transform.apply')}</button>
    {invalid && <output className="numeric-resize-error">{t('transform.resizeError')}</output>}
  </div>
}

/** A filled field with its label above and its unit inside on the right, as in the phone detail sheet. */
function PhoneNumberField({ label, unit, children }: { label: string; unit: string; children: React.ReactNode }) {
  return <label className="phone-number-field">
    <span className="phone-fine-label" aria-hidden="true">{label}</span>
    <span className="phone-number-input">{children}<span className="phone-number-unit" aria-hidden="true">{unit}</span></span>
  </label>
}
