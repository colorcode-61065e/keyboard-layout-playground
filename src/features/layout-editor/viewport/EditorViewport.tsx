import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { KeyPalette } from '../palette/KeyPalette'
import { PaletteDisclosure } from '../palette/PaletteDisclosure'
import { useKeyPlacement } from '../placement/useKeyPlacement'
import { PlacementPreview } from '../placement/PlacementPreview'
import { useKeyLifecycle } from '../lifecycle/useKeyLifecycle'
import { attachLifecycleShortcuts } from '../lifecycle/shortcuts'
import '../lifecycle/lifecycle.css'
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
  showInspector = false, showLifecycleStatus = false, onLayoutChange }: {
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
  showLifecycleStatus?: boolean
  onLayoutChange?: (layout: KeyboardLayout) => void
}) {
  const id = useId()
  const namespace = 'viewport-' + id
  const [draftRevision, setDraftRevision] = useState(0)
  const lifecycleIntent = useRef(false)
  const placementActive = useRef<() => boolean>(() => false)
  const { svgRef, state, size, measured, update, panAppearance } = useViewport(initialState)
  const editor = useMoveGesture(svgRef, layout, initialSelection, initialHover, onLayoutChange,
    { pixelsPerU: state.pixelsPerU, initialTransformMode, initialAnchor, legendFont,
      isExternallyBlocked: () => placementActive.current() || svgRef.current?.dataset.panActive === 'true' })
  const { effectiveLayout, formalLayout, visual, selection, hover, movePhase, history, issues,
    controls, controlGesture, controlHover, interactionActive } = editor
  const lifecycle = useKeyLifecycle(layout, editor, () => setDraftRevision(value => value + 1))
  const placement = useKeyPlacement({ svgRef, documentSession: layout, getSettings: () => editor.getLayout().editor,
    isBlocked: () => editor.isOwnInteractionActive() || panAppearance.active, commit: lifecycle.add,
    onCancel: () => { lifecycleIntent.current = false } })
  useEffect(() => { placementActive.current = placement.isActive }, [placement.isActive])
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    return attachLifecycleShortcuts({ svg, keyboard: window, isBlocked: editor.isInteractionActive,
      copy: lifecycle.copy, paste: lifecycle.paste, remove: lifecycle.remove })
  }, [editor.isInteractionActive, lifecycle.copy, lifecycle.paste, lifecycle.remove, svgRef])
  const busy = interactionActive || placement.active || panAppearance.active
  useEffect(() => {
    const clear = () => { lifecycleIntent.current = false }
    window.addEventListener('pointerup', clear)
    window.addEventListener('pointercancel', clear)
    window.addEventListener('lostpointercapture', clear)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('pointerup', clear)
      window.removeEventListener('pointercancel', clear)
      window.removeEventListener('lostpointercapture', clear)
      window.removeEventListener('blur', clear)
    }
  }, [])
  const bounds = useMemo(() => computeSelectionBounds(formalLayout.keys), [formalLayout.keys])
  const box = deriveViewBox(state, size)
  const zoom = (factor: number) => update(zoomViewportAtWorldPoint(state, state.pixelsPerU * factor, state.centerWorld))
  const controlHoverType = controlHover?.type ?? 'none'
  const resizeCursor = controlHover?.type === 'resize-handle' ? controlHover.handle : 'none'
  return <div className={`editor-viewport${showInspector ? ' editor-viewport-with-inspector' : ''}`} role="group" aria-label={label}
    onPointerDownCapture={event => { lifecycleIntent.current = event.target instanceof Element && !!event.target.closest('[data-lifecycle-intent]') }}
    onPointerUpCapture={() => { queueMicrotask(() => { lifecycleIntent.current = false }) }}
    onPointerCancelCapture={() => { lifecycleIntent.current = false }}
    onBlurCapture={event => { if (lifecycleIntent.current) event.stopPropagation() }}>

    <div className="editor-viewport-main">
    <div className="lifecycle-panel">
    <div className="lifecycle-toolbar" role="group" aria-label="Key lifecycle controls">
      <button type="button" data-inspector-navigation data-lifecycle-intent disabled={busy || selection.selectedKeyIds.length === 0}
        onClick={lifecycle.duplicate}>Duplicate Keys</button>
      <button type="button" data-inspector-navigation data-lifecycle-intent disabled={busy || selection.selectedKeyIds.length === 0}
        onClick={lifecycle.copy}>Copy Keys</button>
      <button type="button" data-inspector-navigation data-lifecycle-intent disabled={busy || !lifecycle.canPaste}
        onClick={lifecycle.paste}>Paste</button>
      <button type="button" data-inspector-navigation data-lifecycle-intent className="lifecycle-delete"
        disabled={busy || selection.selectedKeyIds.length === 0} onClick={lifecycle.remove}>Delete Keys</button>
    </div>
    <div className="lifecycle-feedback"><span aria-label="Internal clipboard">Internal clipboard: {lifecycle.clipboardLabel}</span>
      <span role="status">{lifecycle.message}</span></div>
    <PaletteDisclosure documentSession={layout} initiallyOpen={layout.keys.length === 0}
      disabled={interactionActive || panAppearance.active}
      onNavigate={() => setDraftRevision(value => value + 1)} onCancel={placement.cancel}>
      <KeyPalette selectedPresetId={placement.appearance.preset?.id}
        placementLabel={placement.active ? placement.appearance.preset?.label : undefined} cancelPlacement={placement.cancel}
        disabled={interactionActive || panAppearance.active}
        legendFont={legendFont} beginPalettePointer={placement.beginPalettePointer}
        handlePresetClick={(preset, event) => { setDraftRevision(value => value + 1); placement.handlePresetClick(preset, event) }} />
    </PaletteDisclosure>
    </div>
    <svg ref={svgRef} className="editor-viewport-svg" role="img" aria-label={label + ' canvas'}
      tabIndex={0} aria-describedby={id + '-help'}
      viewBox={[box.x, box.y, box.width, box.height].join(' ')}
      data-placement-active={placement.active} data-pan-active={panAppearance.active} data-pan-armed={panAppearance.armed}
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
      <PlacementPreview previewKey={placement.appearance.previewKey} resourceNamespace={namespace + '-placement'} legendFont={legendFont} />
    </svg>
    <div className="viewport-controls" role="group" aria-label="Viewport controls">
      <button type="button" aria-label="Zoom In" disabled={!measured || busy || state.pixelsPerU >= T.maxPixelsPerU}
        onClick={() => zoom(T.zoomFactor)}>Zoom In</button>
      <button type="button" aria-label="Zoom Out" disabled={!measured || busy || state.pixelsPerU <= T.minPixelsPerU}
        onClick={() => zoom(1 / T.zoomFactor)}>Zoom Out</button>
      <button type="button" aria-label="Fit layout" disabled={!measured || busy}
        onClick={() => update(fitViewportToBounds(bounds, size))}>Fit</button>
      <output aria-label="Zoom scale">{state.pixelsPerU.toFixed(1)} px/u</output>
    </div>
    <EditorTransformToolbar layout={formalLayout} selection={selection} mode={editor.transformMode}
      anchor={editor.anchor} interactionActive={busy}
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
    {showLifecycleStatus && <div className="lifecycle-diagnostics" aria-label="Lifecycle diagnostics">
      <output>Keys: {formalLayout.keys.length} · Groups: {formalLayout.groups.length} · Issued IDs: {lifecycle.issuedKeyCount} keys / {lifecycle.issuedGroupCount} groups</output>
      <output>Selection: {selection.selectedKeyIds.join(', ') || 'none'} · Active: {selection.activeKeyId ?? 'none'}</output>
      <output>Placement: {placement.appearance.phase} · Paste count: {lifecycle.pasteCount} · Warnings: {issues.filter(issue => issue.severity === 'warning').length}</output>
      <details><summary>Formal key IDs and positions</summary><ul>{formalLayout.keys.map(key => <li key={key.id}>{key.id}: ({key.position.x}, {key.position.y}) · {key.rotation}° · {key.shape.primary.width} × {key.shape.primary.height}u</li>)}</ul></details>
    </div>}
    <p className="viewport-help" id={id + '-help'}>Click: select · Background drag: select area · Shift + drag: add to selection · Key drag: move · Handles: rotate/resize · Shift + click: multi-select · Copy / Paste: Ctrl/Cmd+C / V on canvas · Delete: selected keys · Escape: clear/cancel · Wheel: zoom · Space + left / middle drag: pan</p></div>
    {showInspector && <KeyInspector layout={formalLayout} selection={selection} issues={issues}
      interactionActive={busy} commit={editor.applyKeyProperty} draftRevision={draftRevision} lifecycleGroups={lifecycle.groupActions}
      fontPreference={fontPreference} initialTab={initialInspectorTab}
      commitBulk={editor.applyBulkKeyProperties} commitDocument={lifecycle.commitDocument} setSelection={next => editor.selectKeyIds(next.selectedKeyIds)} />}
  </div>
}
