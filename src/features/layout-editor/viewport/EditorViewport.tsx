import { useId, useMemo } from 'react'
import type { KeyboardLayout } from '../../../core/model/layout'
import type { SelectionState } from '../../../core/editor/selectionState'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import { VIEWPORT_TOKENS as T } from '../../../core/viewport/tokens'
import type { ViewportState } from '../../../core/viewport/types'
import { deriveViewBox, fitViewportToBounds, zoomViewportAtWorldPoint } from '../../../core/viewport/viewport'
import { LayoutArtwork } from '../rendering/LayoutArtwork'
import { EditorSelectionOverlay } from '../selection/EditorSelectionOverlay'
import type { HoverTarget } from '../selection/interactions'
import { useMoveGesture } from '../move/useMoveGesture'
import { GridLayer } from './GridLayer'
import { useViewport } from './useViewport'
import './viewport.css'

export function EditorViewport({ layout, initialState, initialSelection, initialHover,
  label = 'Layout viewport', showSelectionStatus = false, showMoveStatus = false, onLayoutChange }: {
  layout: KeyboardLayout
  initialState?: ViewportState
  initialSelection?: SelectionState
  initialHover?: HoverTarget
  label?: string
  showSelectionStatus?: boolean
  showMoveStatus?: boolean
  onLayoutChange?: (layout: KeyboardLayout) => void
}) {
  const id = useId()
  const namespace = 'viewport-' + id
  const { svgRef, state, size, measured, update, panAppearance } = useViewport(initialState)
  const editor = useMoveGesture(svgRef, layout, initialSelection, initialHover, onLayoutChange)
  const { effectiveLayout, formalLayout, visual, selection, hover, movePhase, history } = editor
  const bounds = useMemo(() => computeSelectionBounds(formalLayout.keys), [formalLayout.keys])
  const box = deriveViewBox(state, size)
  const zoom = (factor: number) => update(zoomViewportAtWorldPoint(state, state.pixelsPerU * factor, state.centerWorld))
  const moveActive = movePhase === 'active'
  return <div className="editor-viewport" role="group" aria-label={label}>
    <svg ref={svgRef} className="editor-viewport-svg" role="img" aria-label={label + ' canvas'}
      tabIndex={0} aria-describedby={id + '-help'}
      viewBox={[box.x, box.y, box.width, box.height].join(' ')}
      data-pan-active={panAppearance.active} data-pan-armed={panAppearance.armed}
      data-move-state={movePhase} data-editor-hover={hover?.type ?? 'none'}
      style={{ background: visual.background.value, visibility: measured ? 'visible' : 'hidden' }}>
      {effectiveLayout.editor.showGrid && <GridLayer spacing={effectiveLayout.editor.gridSpacing} pixelsPerU={state.pixelsPerU}
        viewBox={box} background={visual.background.value} patternId={namespace + '-grid'} />}
      <g data-layer="world-artwork"><LayoutArtwork visual={visual} resourceNamespace={namespace} /></g>
      <EditorSelectionOverlay layout={effectiveLayout} groups={visual.groups} selection={selection} hover={hover}
        pixelsPerU={state.pixelsPerU} />
    </svg>
    <div className="viewport-controls" role="group" aria-label="Viewport controls">
      <button type="button" aria-label="Zoom In" disabled={!measured || panAppearance.active || moveActive || state.pixelsPerU >= T.maxPixelsPerU}
        onClick={() => zoom(T.zoomFactor)}>Zoom In</button>
      <button type="button" aria-label="Zoom Out" disabled={!measured || panAppearance.active || moveActive || state.pixelsPerU <= T.minPixelsPerU}
        onClick={() => zoom(1 / T.zoomFactor)}>Zoom Out</button>
      <button type="button" aria-label="Fit layout" disabled={!measured || panAppearance.active || moveActive}
        onClick={() => update(fitViewportToBounds(bounds, size))}>Fit</button>
      <output aria-label="Zoom scale">{state.pixelsPerU.toFixed(1)} px/u</output>
    </div>
    {showSelectionStatus && <output className="selection-status" aria-label="Selection status">
      Selected: {selection.selectedKeyIds.join(', ') || 'none'} · Active: {selection.activeKeyId ?? 'none'} · Hover: {
        hover?.type === 'key' ? hover.keyId : hover?.type === 'group' ? hover.groupId : 'none'}
    </output>}
    {showMoveStatus && <output className="move-status" aria-label="Move status">
      Move: {movePhase} · History: {history.past.length} undo / {history.future.length} redo
    </output>}
    <p className="viewport-help" id={id + '-help'}>Click: select · Drag: move · Shift + click: multi-select · Escape: clear/cancel · Wheel: zoom · Space + left / middle drag: pan</p>
  </div>
}
