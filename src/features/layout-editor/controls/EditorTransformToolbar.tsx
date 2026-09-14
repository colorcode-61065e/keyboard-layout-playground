import { useState } from 'react'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { Anchor } from '../../../core/geometry/rect'
import type { KeyboardLayout } from '../../../core/model/layout'
import { parseNumericRotationInput } from './numericRotation'
import type { TransformMode } from './types'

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
  const selectedKey = selection.selectedKeyIds.length === 1
    ? layout.keys.find(key => key.id === selection.selectedKeyIds[0]) : undefined
  const count = selection.selectedKeyIds.length
  const rotationMode = mode !== 'resize'
  return <div className="editor-transform-toolbar" role="toolbar" aria-label="Editor transform controls">
    <div className="history-controls" role="group" aria-label="History controls">
      <button type="button" aria-label="Undo" disabled={interactionActive || !canUndo} onClick={undo}>Undo</button>
      <button type="button" aria-label="Redo" disabled={interactionActive || !canRedo} onClick={redo}>Redo</button>
    </div>
    {count === 1 && <div className="transform-mode-controls" role="group" aria-label="Transform mode">
      <button type="button" aria-pressed={mode === 'resize'} disabled={interactionActive}
        onClick={() => setMode('resize')}>Resize</button>
      <button type="button" aria-pressed={mode === 'rotate-individual'} disabled={interactionActive}
        onClick={() => setMode('rotate-individual')}>Rotate</button>
    </div>}
    {count > 1 && <div className="transform-mode-controls" role="group" aria-label="Transform mode">
      <button type="button" aria-pressed={mode === 'rotate-individual'} disabled={interactionActive}
        onClick={() => setMode('rotate-individual')}>Rotate Individual</button>
      <button type="button" aria-pressed={mode === 'rotate-selection'} disabled={interactionActive}
        onClick={() => setMode('rotate-selection')}>Rotate Selection</button>
    </div>}
    {count > 0 && rotationMode && <div className="rotation-anchor-control" role="group" aria-label="Rotation anchor">
      <span>Pivot</span>
      <div className="anchor-picker">{ANCHORS.map(item => <button key={item} type="button"
        aria-label={'Rotation anchor ' + item} aria-pressed={anchor === item}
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
  return <div className="numeric-rotation-controls" role="group" aria-label="Relative rotation in degrees">
    <label>Rotate by <input aria-label="Rotate by degrees" inputMode="decimal" value={value}
      aria-invalid={invalid || undefined} disabled={interactionActive}
      onChange={event => setValue(event.target.value)} onKeyDown={keydown} /></label>
    <span aria-hidden="true">deg</span>
    <button type="button" disabled={interactionActive || invalid} onClick={apply}>Apply</button>
    {invalid && <output className="numeric-rotation-error">Use -360 to 360.</output>}
  </div>
}

function NumericResizeControls({ initialWidth, initialHeight, interactionActive, applyNumericResize }: {
  initialWidth: number
  initialHeight: number
  interactionActive: boolean
  applyNumericResize: (values: { width?: number; height?: number }) => boolean
}) {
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
  return <div className="numeric-resize-controls" role="group" aria-label="Primary size in u">
    <label>W <input aria-label="Primary width in u" inputMode="decimal" value={width}
      aria-invalid={invalid || undefined} disabled={interactionActive}
      onChange={event => { setWidth(event.target.value); setInvalid(false) }} onKeyDown={keydown} /></label>
    <label>H <input aria-label="Primary height in u" inputMode="decimal" value={height}
      aria-invalid={invalid || undefined} disabled={interactionActive}
      onChange={event => { setHeight(event.target.value); setInvalid(false) }} onKeyDown={keydown} /></label>
    <span aria-hidden="true">u</span>
    <button type="button" disabled={interactionActive} onClick={apply}>Apply</button>
    {invalid && <output className="numeric-resize-error">Use values greater than 0.</output>}
  </div>
}
