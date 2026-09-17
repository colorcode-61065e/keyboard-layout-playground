import { useId, useMemo } from 'react'
import type { LegendFontRenderSpec } from '../../../core/rendering/types'
import type { LegendFontPreferenceControl } from '../../../shared/legend-fonts/registry'
import type { InspectorTab } from '../inspector/inspectorNavigation'
import type { KeyboardLayout } from '../../../core/model/layout'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { Anchor } from '../../../core/geometry/rect'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import { VIEWPORT_TOKENS as T } from '../../../core/viewport/tokens'
import type { ViewportState } from '../../../core/viewport/types'
import { deriveViewBox, fitViewportToBounds, zoomViewportAtWorldPoint } from '../../../core/viewport/viewport'
import { LayoutArtwork } from '../rendering/LayoutArtwork'
import { MarqueeOverlay } from '../selection/MarqueeOverlay'
import { EditorSelectionOverlay } from '../selection/EditorSelectionOverlay'
import type { HoverTarget } from '../selection/interactions'
import { useMoveGesture } from '../move/useMoveGesture'
import { EditorControlOverlay } from '../controls/EditorControlOverlay'
import { EditorTransformToolbar } from '../controls/EditorTransformToolbar'
import { KeyInspector } from '../inspector/KeyInspector'
import type { TransformMode } from '../controls/types'
import { GridLayer } from './GridLayer'
import { useViewport } from './useViewport'
import './viewport.css'

export function EditorViewport({ layout, initialState, initialSelection, initialHover,
  initialTransformMode, initialAnchor, legendFont, fontPreference, initialInspectorTab,
  label = 'Layout viewport', showSelectionStatus = false, showMoveStatus = false, showTransformStatus = false,
  showInspector = false, onLayoutChange }: {
  legendFont?: LegendFontRenderSpec
  fontPreference?: LegendFontPreferenceControl
  initialInspectorTab?: InspectorTab
  layout: KeyboardLayout
  initialState?: ViewportState
  initialSelection?: SelectionState
  initialHover?: HoverTarget
  initialTransformMode?: TransformMode
  initialAnchor?: Anchor
  label?: string
  showSelectionStatus?: boolean
  showMoveStatus?: boolean
  showTransformStatus?: boolean
  showInspector?: boolean
  onLayoutChange?: (layout: KeyboardLayout) => void
}) {
  const id = useId()
  const namespace = 'viewport-' + id
  const { svgRef, state, size, measured, update, panAppearance } = useViewport(initialState)
  const editor = useMoveGesture(svgRef, layout, initialSelection, initialHover, onLayoutChange,
    { pixelsPerU: state.pixelsPerU, initialTransformMode, initialAnchor, legendFont })
  const { effectiveLayout, formalLayout, visual, selection, hover, movePhase, history, issues,
    controls, controlGesture, controlHover, interactionActive } = editor
  const bounds = useMemo(() => computeSelectionBounds(formalLayout.keys), [formalLayout.keys])
  const box = deriveViewBox(state, size)
  const zoom = (factor: number) => update(zoomViewportAtWorldPoint(state, state.pixelsPerU * factor, state.centerWorld))
  const controlHoverType = controlHover?.type ?? 'none'
  const resizeCursor = controlHover?.type === 'resize-handle' ? controlHover.handle : 'none'
  return <div className={`editor-viewport${showInspector ? ' editor-viewport-with-inspector' : ''}`} role="group" aria-label={label}>
    <div className="editor-viewport-main"><svg ref={svgRef} className="editor-viewport-svg" role="img" aria-label={label + ' canvas'}
      tabIndex={0} aria-describedby={id + '-help'}
      viewBox={[box.x, box.y, box.width, box.height].join(' ')}
      data-pan-active={panAppearance.active} data-pan-armed={panAppearance.armed}
      data-move-state={movePhase} data-editor-hover={hover?.type ?? 'none'}
      data-control-gesture={controlGesture.kind} data-control-hover={controlHoverType}
      data-resize-cursor={resizeCursor}
      style={{ background: visual.background.value, visibility: measured ? 'visible' : 'hidden' }}>
      {effectiveLayout.editor.showGrid && <GridLayer spacing={effectiveLayout.editor.gridSpacing} pixelsPerU={state.pixelsPerU}
        viewBox={box} background={visual.background.value} patternId={namespace + '-grid'} />}
      <g data-layer="world-artwork"><LayoutArtwork visual={visual} resourceNamespace={namespace} /></g>
      <EditorSelectionOverlay layout={effectiveLayout} groups={visual.groups} selection={selection} hover={hover}
        pixelsPerU={state.pixelsPerU} />
      <MarqueeOverlay bounds={editor.marquee} pixelsPerU={state.pixelsPerU} />
      {!movePhase.endsWith('marquee') && <EditorControlOverlay visual={controls} activeTarget={controlGesture.target}
        invalid={controlGesture.kind === 'resize' && !controlGesture.candidateValid} />}
    </svg>
    <div className="viewport-controls" role="group" aria-label="Viewport controls">
      <button type="button" aria-label="Zoom In" disabled={!measured || panAppearance.active || interactionActive || state.pixelsPerU >= T.maxPixelsPerU}
        onClick={() => zoom(T.zoomFactor)}>Zoom In</button>
      <button type="button" aria-label="Zoom Out" disabled={!measured || panAppearance.active || interactionActive || state.pixelsPerU <= T.minPixelsPerU}
        onClick={() => zoom(1 / T.zoomFactor)}>Zoom Out</button>
      <button type="button" aria-label="Fit layout" disabled={!measured || panAppearance.active || interactionActive}
        onClick={() => update(fitViewportToBounds(bounds, size))}>Fit</button>
      <output aria-label="Zoom scale">{state.pixelsPerU.toFixed(1)} px/u</output>
    </div>
    <EditorTransformToolbar layout={formalLayout} selection={selection} mode={editor.transformMode}
      anchor={editor.anchor} interactionActive={interactionActive}
      canUndo={history.past.length > 0} canRedo={history.future.length > 0}
      setMode={editor.setTransformMode} setAnchor={editor.setAnchor}
      applyNumericResize={editor.applyNumericResize} applyNumericRotation={editor.applyNumericRotation}
      undo={editor.undo} redo={editor.redo} />
    {showSelectionStatus && <output className="selection-status" aria-label="Selection status">
      Selected: {selection.selectedKeyIds.join(', ') || 'none'} · Active: {selection.activeKeyId ?? 'none'} · Hover: {
        hover?.type === 'key' ? hover.keyId : hover?.type === 'group' ? hover.groupId : 'none'}
    </output>}
    {showMoveStatus && <output className="move-status" aria-label="Move status">
      Move: {movePhase} · History: {history.past.length} undo / {history.future.length} redo
    </output>}
    {showTransformStatus && <output className="transform-status" aria-label="Transform status">
      Mode: {editor.transformMode} · Pivot: {editor.anchor} · Gesture: {controlGesture.kind}{
        controlGesture.kind === 'resize' && !controlGesture.candidateValid ? ' (invalid)' : ''}
    </output>}
    <p className="viewport-help" id={id + '-help'}>Click: select · Background drag: select area · Shift + drag: add to selection · Key drag: move · Handles: rotate/resize · Shift + click: multi-select · Escape: clear/cancel · Wheel: zoom · Space + left / middle drag: pan</p></div>
    {showInspector && <KeyInspector layout={formalLayout} selection={selection} issues={issues}
      interactionActive={interactionActive} commit={editor.applyKeyProperty}
      fontPreference={fontPreference} initialTab={initialInspectorTab}
      commitBulk={editor.applyBulkKeyProperties} commitDocument={editor.applyDocumentOperation} setSelection={next => editor.selectKeyIds(next.selectedKeyIds)} />}
  </div>
}
