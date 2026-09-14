import { useId, useMemo } from 'react'
import type { KeyboardLayout } from '../../../core/model/layout'
import type { SelectionState } from '../../../core/editor/selectionState'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { VIEWPORT_TOKENS as T } from '../../../core/viewport/tokens'
import type { ViewportState } from '../../../core/viewport/types'
import { deriveViewBox, fitViewportToBounds, zoomViewportAtWorldPoint } from '../../../core/viewport/viewport'
import { LayoutArtwork } from '../rendering/LayoutArtwork'
import { EditorSelectionOverlay } from '../selection/EditorSelectionOverlay'
import type { HoverTarget } from '../selection/interactions'
import { useEditorSelection } from '../selection/useEditorSelection'
import { GridLayer } from './GridLayer'
import { useViewport } from './useViewport'
import './viewport.css'

export function EditorViewport({ layout, initialState, initialSelection, initialHover,
  label = 'Layout viewport', showSelectionStatus = false }: {
  layout: KeyboardLayout
  initialState?: ViewportState
  initialSelection?: SelectionState
  initialHover?: HoverTarget
  label?: string
  showSelectionStatus?: boolean
}) {
  const id = useId()
  const namespace = 'viewport-' + id
  const { svgRef, state, size, measured, update, panAppearance } = useViewport(initialState)
  const visual = useMemo(() => computeLayoutVisual(layout), [layout])
  const { selection, hover } = useEditorSelection(svgRef, layout, visual.groups, initialSelection, initialHover)
  const bounds = useMemo(() => computeSelectionBounds(layout.keys), [layout.keys])
  const box = deriveViewBox(state, size)
  const zoom = (factor: number) => update(zoomViewportAtWorldPoint(state, state.pixelsPerU * factor, state.centerWorld))
  return <div className="editor-viewport" role="group" aria-label={label}>
    <svg ref={svgRef} className="editor-viewport-svg" role="img" aria-label={label + ' canvas'}
      tabIndex={0} aria-describedby={id + '-help'}
      viewBox={[box.x, box.y, box.width, box.height].join(' ')}
      data-pan-active={panAppearance.active} data-pan-armed={panAppearance.armed}
      style={{ background: visual.background.value, visibility: measured ? 'visible' : 'hidden' }}>
      {layout.editor.showGrid && <GridLayer spacing={layout.editor.gridSpacing} pixelsPerU={state.pixelsPerU}
        viewBox={box} background={visual.background.value} patternId={namespace + '-grid'} />}
      <g data-layer="world-artwork"><LayoutArtwork visual={visual} resourceNamespace={namespace} /></g>
      <EditorSelectionOverlay layout={layout} groups={visual.groups} selection={selection} hover={hover}
        pixelsPerU={state.pixelsPerU} />
    </svg>
    <div className="viewport-controls" role="group" aria-label="Viewport controls">
      <button type="button" aria-label="Zoom In" disabled={!measured || panAppearance.active || state.pixelsPerU >= T.maxPixelsPerU}
        onClick={() => zoom(T.zoomFactor)}>Zoom In</button>
      <button type="button" aria-label="Zoom Out" disabled={!measured || panAppearance.active || state.pixelsPerU <= T.minPixelsPerU}
        onClick={() => zoom(1 / T.zoomFactor)}>Zoom Out</button>
      <button type="button" aria-label="Fit layout" disabled={!measured || panAppearance.active}
        onClick={() => update(fitViewportToBounds(bounds, size))}>Fit</button>
      <output aria-label="Zoom scale">{state.pixelsPerU.toFixed(1)} px/u</output>
    </div>
    {showSelectionStatus && <output className="selection-status" aria-label="Selection status">
      Selected: {selection.selectedKeyIds.join(', ') || 'none'} · Active: {selection.activeKeyId ?? 'none'} · Hover: {
        hover?.type === 'key' ? hover.keyId : hover?.type === 'group' ? hover.groupId : 'none'}
    </output>}
    <p className="viewport-help" id={id + '-help'}>Click: select · Shift + click: multi-select · Escape: clear · Wheel: zoom · Space + left / middle drag: pan</p>
  </div>
}
