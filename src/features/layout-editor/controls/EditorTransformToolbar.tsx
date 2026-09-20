import { useState } from 'react'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { Anchor } from '../../../core/geometry/rect'
import type { KeyboardLayout } from '../../../core/model/layout'
import { parseNumericRotationInput } from './numericRotation'
import type { TransformMode } from './types'
import { useTranslation } from 'react-i18next'
import '../../../app/i18n/i18n'

const ANCHORS: readonly Anchor[] = [
  'top-left', 'top-center', 'top-right',
  'center-left', 'center', 'center-right',
  'bottom-left', 'bottom-center', 'bottom-right',
]

export function EditorTransformToolbar({ layout, selection, mode, anchor, interactionActive,
  canUndo, canRedo, setMode, setAnchor, applyNumericResize, applyNumericRotation, undo, redo }: {
  layout: KeyboardLayout
  selection: SelectionState
  mode: TransformMode
  anchor: Anchor
  interactionActive: boolean
  canUndo: boolean
  canRedo: boolean
  setMode: (mode: TransformMode) => void
  setAnchor: (anchor: Anchor) => void
  applyNumericResize: (values: { width?: number; height?: number }) => boolean
  applyNumericRotation: (deltaDegrees: number) => boolean
  undo: () => void
  redo: () => void
}) {
  const { t } = useTranslation()
  const selectedKey = selection.selectedKeyIds.length === 1
    ? layout.keys.find(key => key.id === selection.selectedKeyIds[0]) : undefined
  const count = selection.selectedKeyIds.length
  const rotationMode = mode !== 'resize'
  return <div className="editor-transform-toolbar" role="toolbar" aria-label={t('transform.controls')}>
    <div className="history-controls" role="group" aria-label={t('transform.history')}>
      <button type="button" aria-label={t('transform.undo')} disabled={interactionActive || !canUndo} onClick={undo}>{t('transform.undo')}</button>
      <button type="button" aria-label={t('transform.redo')} disabled={interactionActive || !canRedo} onClick={redo}>{t('transform.redo')}</button>
    </div>
    {count === 1 && <div className="transform-mode-controls" role="group" aria-label={t('transform.mode')}>
      <button type="button" aria-pressed={mode === 'resize'} disabled={interactionActive}
        onClick={() => setMode('resize')}>{t('transform.resize')}</button>
      <button type="button" aria-pressed={mode === 'rotate-individual'} disabled={interactionActive}
        onClick={() => setMode('rotate-individual')}>{t('transform.rotate')}</button>
    </div>}
    {count > 1 && <div className="transform-mode-controls" role="group" aria-label={t('transform.mode')}>
      <button type="button" aria-pressed={mode === 'rotate-individual'} disabled={interactionActive}
        onClick={() => setMode('rotate-individual')}>{t('transform.rotateIndividual')}</button>
      <button type="button" aria-pressed={mode === 'rotate-selection'} disabled={interactionActive}
        onClick={() => setMode('rotate-selection')}>{t('transform.rotateSelection')}</button>
    </div>}
    {count > 0 && rotationMode && <div className="rotation-anchor-control" role="group" aria-label={t('transform.anchor')}>
      <span>{t('transform.pivot')}</span>
      <div className="anchor-picker">{ANCHORS.map(item => <button key={item} type="button"
        aria-label={t('transform.anchorValue', { anchor: item })} aria-pressed={anchor === item}
        disabled={interactionActive} onClick={() => setAnchor(item)}><span aria-hidden="true" /></button>)}</div>
    </div>}
    {count > 0 && rotationMode && <NumericRotationControls
      key={`${selection.selectedKeyIds.join(':')}:${mode}`}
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
  </div>
}

function NumericRotationControls({ interactionActive, applyNumericRotation }: {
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
  return <div className="numeric-rotation-controls" role="group" aria-label={t('transform.relative')}>
    <label>{t('transform.rotateBy')} <input aria-label={t('transform.rotateByAria')} inputMode="decimal" value={value}
      aria-invalid={invalid || undefined} disabled={interactionActive}
      onChange={event => setValue(event.target.value)} onKeyDown={keydown} /></label>
    <span aria-hidden="true">deg</span>
    <button type="button" disabled={interactionActive || invalid} onClick={apply}>{t('transform.apply')}</button>
    {invalid && <output className="numeric-rotation-error">{t('transform.rotationError')}</output>}
  </div>
}

function NumericResizeControls({ initialWidth, initialHeight, interactionActive, applyNumericResize }: {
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
