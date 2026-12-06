import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { KeyPalette } from '../palette/KeyPalette'
import { PaletteDisclosure } from '../palette/PaletteDisclosure'
import { useKeyPlacement } from '../placement/useKeyPlacement'
import { PlacementPreview } from '../placement/PlacementPreview'
import { useKeyLifecycle } from '../lifecycle/useKeyLifecycle'
import { attachLifecycleShortcuts } from '../lifecycle/shortcuts'
import '../lifecycle/lifecycle.css'
import type { LegendFontRenderSpec } from '../../../core/rendering/types'
import { resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'
import type { LegendFontPreferenceControl, LegendFontPreset } from '../../../shared/legend-fonts/registry'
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
import { useLayoutEditor } from '../editor/useLayoutEditor'
import { EditorControlOverlay } from '../controls/EditorControlOverlay'
import { CanvasHud } from './CanvasHud'
import { KeyInspector } from '../inspector/KeyInspector'
import type { TransformMode } from '../controls/types'
import { GridLayer } from './GridLayer'
import { useViewport } from './useViewport'
import './viewport.css'
import { DocumentDialog } from '../io/DocumentDialog'
import type { ImportInput, ImportSample } from '../io/importSession'
import { IssueMessage } from '../io/IssueList'
import type { TomlImportIssue } from '../../../core/io/toml/types'
import { ExportDialog } from '../io/ExportDialog'
import type { DocumentAction } from '../io/DocumentMenu'
import { CanvasControlDescription, EditorUtilities } from './EditorUtilities'
import { TemplateDialog } from '../templates/TemplateDialog'
import { createClipboardWriter } from '../io/browserIo'
import type { ExportSnapshot } from '../io/exportSession'
import { useTranslation } from 'react-i18next'
import { useLanguageGuard } from '../../../shared/i18n/languageContext'
import { UiMessage } from '../feedback/UiMessage'
import type { UiMessageDescriptor } from '../feedback/uiMessageDescriptor'
import { attachPointerOwnershipCoordinator } from '../pointer/ownership'
import type { PointerOwnershipController, PointerOwnershipState, TouchNavigationCancelReason } from '../pointer/ownership'
import type { CancelablePointerInteractionController } from '../pointer/cancelReason'
import type { EdgeAutoPanStatus, LiveViewportBridge } from './edgeAutoPan'

type DocumentModal =
  | { kind: 'new' | 'import' | 'template'; session: object; token: object; input?: ImportInput }
  | { kind: 'export'; session: object; token: object; snapshot: ExportSnapshot }

export function EditorViewport({ layout, initialState, initialSelection, initialHover,
  initialTransformMode, initialAnchor, legendFont, fontPreference, initialInspectorTab,
  exportLegendFont = legendFont, exportFontPreset,
  label, showSelectionStatus = false, showMoveStatus = false, showTransformStatus = false,
  showInspector = false, showLifecycleStatus = false, showTouchStatus = false,
  onLayoutChange, importSamples = [], documentSession, utilityTrailing, initialImport, initialImportIssues }: {
  documentSession?: object
  /**
   * Opens the Import dialog with this input already validated, so replacing still needs confirmation:
   * on mount, and again whenever a new input object arrives while no dialog is open.
   */
  initialImport?: ImportInput
  /**
   * Issues of a layout that was imported before mount without the Import dialog. The mount then
   * announces the import as the dialog would, with these Warnings, until the next message replaces it,
   * and fits the layout into the canvas once the canvas has its first size, as an import through
   * the dialog does.
   */
  initialImportIssues?: readonly TomlImportIssue[]
  importSamples?: readonly ImportSample[]
  legendFont?: LegendFontRenderSpec
  exportLegendFont?: LegendFontRenderSpec
  exportFontPreset?: LegendFontPreset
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
  showTouchStatus?: boolean
  onLayoutChange?: (layout: KeyboardLayout) => void
  utilityTrailing?: ReactNode
}) {
  const { t } = useTranslation()
  const effectiveLabel = label ?? t('viewport.label')
  const id = useId()
  const namespace = 'viewport-' + id
  const [document, setDocument] = useState(() => ({ external: documentSession, layout: structuredClone(layout), token: {}, number: 1 }))
  // External fixture replacement uses the same explicit session boundary; normal edits do not.
  if (document.external !== documentSession) setDocument({ external: documentSession, layout: structuredClone(layout), token: {}, number: document.number + 1 })
  const session = document.token
  const sessionLayout = document.layout
  const liveSession = useRef(session)
  useLayoutEffect(() => { liveSession.current = session }, [session])
  const [modal, setModal] = useState<DocumentModal | undefined>(() => initialImport
    && { kind: 'import', session: document.token, token: {}, input: initialImport })
  const [receivedImport, setReceivedImport] = useState(initialImport)
  if (receivedImport !== initialImport) {
    setReceivedImport(initialImport)
    if (initialImport && !modal) setModal({ kind: 'import', session, token: {}, input: initialImport })
  }
  const [clipboardWriter] = useState(createClipboardWriter)
  const modalLive = useRef(modal)
  if (modal && modal.session !== session) setModal(undefined)
  useLayoutEffect(() => { modalLive.current = modal?.session === session ? modal : undefined }, [modal, session])
  const menuTrigger = useRef<HTMLButtonElement>(null)
  const [initialNotice] = useState(() => initialImportIssues && { message: {
    code: 'document-imported', kind: 'status',
    values: { keys: layout.keys.length, groups: layout.groups.length, tags: layout.tags.length },
  } satisfies UiMessageDescriptor, issues: initialImportIssues.filter(issue => issue.severity === 'warning') })
  const [notification, setNotification] = useState<UiMessageDescriptor | undefined>(initialNotice?.message)
  const [imeComposing, setImeComposing] = useState(false)
  const imeComposingLive = useRef(false)
  // The session whose layout has been fitted. A new session from the dialogs is fitted once; the first
  // session is fitted only when it was imported before mount, not when it was restored or given.
  const fittedSession = useRef<object | undefined>(initialImportIssues === undefined ? session : undefined)
  const [draftRevision, setDraftRevision] = useState(0)
  const lifecycleIntent = useRef(false)
  const placementActive = useRef<() => boolean>(() => false)
  const ownershipController = useRef<PointerOwnershipController | undefined>(undefined)
  const [pointerOwnership, setPointerOwnership] = useState<PointerOwnershipState>({
    owner: { kind: 'idle' }, touches: [], driverPointerIds: [],
  })
  const [multiSelectState, setMultiSelectState] = useState(() => ({ session, enabled: false }))
  if (multiSelectState.session !== session) setMultiSelectState({ session, enabled: false })
  const multiSelectMode = multiSelectState.session === session && multiSelectState.enabled
  const multiSelectModeLive = useRef(multiSelectMode)
  useLayoutEffect(() => { multiSelectModeLive.current = multiSelectMode }, [multiSelectMode])
  const getMultiSelectMode = useCallback(() => multiSelectModeLive.current, [])
  const [edgeAutoPan, setEdgeAutoPan] = useState<EdgeAutoPanStatus>({ active: false, velocity: { x: 0, y: 0 } })
  const handleEdgeAutoPanChange = useCallback((status: EdgeAutoPanStatus) => setEdgeAutoPan(status), [])
  const ownershipBridge = useMemo(() => ({
    claim: (kind: Parameters<PointerOwnershipController['claim']>[0], pointerId?: number) =>
      ownershipController.current?.claim(kind, pointerId) ?? false,
    release: (kind: Parameters<PointerOwnershipController['release']>[0], pointerId?: number) =>
      ownershipController.current?.release(kind, pointerId),
    canStartDocumentPointer: (pointerId: number, pointerType: string) =>
      ownershipController.current?.canStartDocumentPointer(pointerId, pointerType) ?? false,
  }), [])
  const handleMousePanOwnershipChange = useCallback((pointerId: number, owned: boolean) => {
    if (owned) return ownershipBridge.claim('viewport-mouse-pan', pointerId)
    ownershipBridge.release('viewport-mouse-pan', pointerId)
    return true
  }, [ownershipBridge])
  const handleTouchNavigationCancelRequested = useCallback((reason: TouchNavigationCancelReason) => {
    ownershipController.current?.cancelTouchNavigation(reason)
  }, [])
  const viewport = useViewport(initialState, session, () => !!modalLive.current, {
    onMousePanOwnershipChange: handleMousePanOwnershipChange,
    onTouchNavigationCancelRequested: handleTouchNavigationCancelRequested,
  })
  const { svgRef, state, size, measured, update, panAppearance } = viewport
  const viewportBridge = useMemo<LiveViewportBridge>(() => ({
    getState: viewport.getState,
    getSize: viewport.getSize,
    setState: update,
    clientToViewportLocal: viewport.clientToViewportLocal,
    clientToWorld: viewport.clientToWorld,
  }), [update, viewport.clientToViewportLocal, viewport.clientToWorld, viewport.getSize, viewport.getState])
  const viewportInteractionIsActive = viewport.isInteractionActive
  const interactionControllers = useRef<{
    getMove: () => CancelablePointerInteractionController | undefined
    getControl: () => CancelablePointerInteractionController | undefined
  }>({ getMove: () => undefined, getControl: () => undefined })
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const controller = attachPointerOwnershipCoordinator(svg, window, {
      isPlacementActive: () => placementActive.current(),
      getMoveController: () => interactionControllers.current.getMove(),
      getControlController: () => interactionControllers.current.getControl(),
      getTouchNavigationController: viewport.getTouchNavigationController,
      onStateChange: setPointerOwnership,
    })
    ownershipController.current = controller
    return () => {
      controller.detach()
      if (ownershipController.current === controller) ownershipController.current = undefined
    }
  }, [session, svgRef, viewport.getTouchNavigationController])
  const editor = useLayoutEditor(svgRef, sessionLayout, initialSelection, initialHover, onLayoutChange,
    { documentSession: session, pixelsPerU: state.pixelsPerU, initialTransformMode, initialAnchor, legendFont,
      pointerOwnership: ownershipBridge,
      getMultiSelectMode, viewport: viewportBridge, onEdgeAutoPanChange: handleEdgeAutoPanChange,
      isExternallyBlocked: () => !!modalLive.current || placementActive.current() || viewportInteractionIsActive() })
  const { effectiveLayout, formalLayout, visual, selection, hover, movePhase, history, issues,
    controls, controlGesture, controlHover, interactionActive } = editor
  const lifecycle = useKeyLifecycle(sessionLayout, editor, () => setDraftRevision(value => value + 1), session)
  const placement = useKeyPlacement({ svgRef, documentSession: session, getSettings: () => editor.getLayout().editor,
    isBlocked: () => !!modalLive.current || editor.isOwnInteractionActive() || viewportInteractionIsActive(), commit: lifecycle.add,
    viewport: viewportBridge,
    onOwnershipChange: owned => {
      if (owned) ownershipBridge.claim('placement')
      else ownershipBridge.release('placement')
    },
    onCancel: () => { lifecycleIntent.current = false } })
  useLayoutEffect(() => {
    placementActive.current = placement.isActive
    interactionControllers.current = { getMove: editor.getMoveController, getControl: editor.getControlController }
  }, [editor.getControlController, editor.getMoveController, placement.isActive])
  const editorInteractionIsActive = editor.isInteractionActive
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    return attachLifecycleShortcuts({ svg, keyboard: window,
      isBlocked: () => editorInteractionIsActive() || viewportInteractionIsActive(),
      copy: lifecycle.copy, paste: lifecycle.paste, remove: lifecycle.remove })
  }, [editorInteractionIsActive, lifecycle.copy, lifecycle.paste, lifecycle.remove, svgRef, viewportInteractionIsActive])
  const viewportInteractionActive = viewport.interaction.kind !== 'idle'
  const busy = interactionActive || placement.active || viewportInteractionActive
  const ioBusy = interactionActive || placement.pointerActive || viewportInteractionActive
  const isOwnInteractionActive = editor.isOwnInteractionActive
  const isPlacementPointerActive = placement.isPointerActive
  const languageGuard = useCallback(() => !!modalLive.current || imeComposingLive.current
    || isOwnInteractionActive() || isPlacementPointerActive() || viewportInteractionIsActive(),
  [isOwnInteractionActive, isPlacementPointerActive, viewportInteractionIsActive])
  useLanguageGuard(ioBusy || !!modal || imeComposing, languageGuard)
  const openDocumentDialog = (kind: DocumentAction) => {
    if (modalLive.current || editor.isOwnInteractionActive() || placement.isPointerActive()
      || viewportInteractionIsActive()) return
    placement.cancel()
    setDraftRevision(value => value + 1)
    const next: DocumentModal = kind === 'export'
      ? { kind, session, token: {}, snapshot: { layout: structuredClone(editor.getLayout()), revision: editor.getDocumentRevision() } }
      : { kind, session, token: {} }
    modalLive.current = next
    setModal(next)
  }
  const closeDocumentDialog = () => {
    modalLive.current = undefined
    setModal(undefined)
    requestAnimationFrame(() => {
      if (!modalLive.current && menuTrigger.current?.isConnected) menuTrigger.current.focus({ preventScroll: true })
    })
  }
  useEffect(() => () => { modalLive.current = undefined }, [])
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
  // World bounds of every key, rotated keys included. Fit layout and the fit after an import share this.
  const bounds = useMemo(() => computeSelectionBounds(formalLayout.keys), [formalLayout.keys])
  const fitLayout = useCallback(() => update(fitViewportToBounds(bounds, size)), [bounds, size, update])
  useEffect(() => {
    // Waits for the canvas's measured size: fitting the placeholder size would centre on the wrong point.
    if (fittedSession.current === session || !measured || size.width <= 0 || size.height <= 0
      || editor.formalSession !== session) return
    fittedSession.current = session
    fitLayout()
  }, [editor.formalSession, fitLayout, measured, session, size])
  const box = deriveViewBox(state, size)
  const zoom = (factor: number) => update(zoomViewportAtWorldPoint(state, state.pixelsPerU * factor, state.centerWorld))
  const controlHoverType = controlHover?.type ?? 'none'
  const resizeCursor = controlHover?.type === 'resize-handle' ? controlHover.handle : 'none'
  const isCurrentModal = (current: DocumentModal) => liveSession.current === session && modalLive.current?.token === current.token
  const replaceFromModal = (current: DocumentModal, next: KeyboardLayout) => {
    if (!isCurrentModal(current)) return false
    // Consume before state updates: stale or duplicate callbacks cannot replace twice.
    modalLive.current = undefined
    const owned = structuredClone(next)
    editor.replaceDocument(owned)
    lifecycle.replaceSession(owned)
    setDocument({ external: documentSession, layout: owned, token: {}, number: document.number + 1 })
    setNotification({ code: current.kind === 'new' ? 'document-new' : current.kind === 'template' ? 'document-template' : 'document-imported', kind: 'status',
      values: { keys: owned.keys.length, groups: owned.groups.length, tags: owned.tags.length } })
    onLayoutChange?.(owned)
    return true
  }
  return <div className={`editor-viewport${showInspector ? ' editor-viewport-with-inspector' : ''}`} role="group" aria-label={effectiveLabel}
    onCompositionStartCapture={() => { imeComposingLive.current = true; setImeComposing(true) }}
    onCompositionEndCapture={() => { imeComposingLive.current = false; setImeComposing(false) }}
    onPointerDownCapture={event => { lifecycleIntent.current = event.target instanceof Element && !!event.target.closest('[data-lifecycle-intent]') }}
    onPointerUpCapture={() => { queueMicrotask(() => { lifecycleIntent.current = false }) }}
    onPointerCancelCapture={() => { lifecycleIntent.current = false }}
    onBlurCapture={event => { if (lifecycleIntent.current) event.stopPropagation() }}>

    {modal && modal.session === session && (modal.kind === 'new' || modal.kind === 'import') && <DocumentDialog kind={modal.kind} session={session} samples={importSamples} initialInput={modal.input}
      isCurrent={() => isCurrentModal(modal)} close={closeDocumentDialog} replace={next => replaceFromModal(modal, next)} />}
    {modal && modal.session === session && modal.kind === 'template' && <TemplateDialog legendFont={legendFont}
      isCurrent={() => isCurrentModal(modal)} close={closeDocumentDialog} replace={next => replaceFromModal(modal, next)} />}
    {modal && modal.session === session && modal.kind === 'export' && <ExportDialog session={session}
      initialSnapshot={modal.snapshot} revision={editor.documentRevision} clipboardWriter={clipboardWriter}
      exportLegendFont={exportLegendFont ?? legendFont ?? { fontFamily: 'Helvetica, Arial, sans-serif', fontWeight: 400, fontStyle: 'normal' }}
      exportFontPreset={exportFontPreset ?? resolveLegendFontPreset(undefined)}
      getSnapshot={() => ({ layout: structuredClone(editor.getLayout()), revision: editor.getDocumentRevision() })}
      isCurrent={() => liveSession.current === session && modalLive.current?.token === modal.token}
      close={closeDocumentDialog} showDiagnostics={showLifecycleStatus} />}
    <div className="editor-pre-canvas" inert={!!modal}>
    <EditorUtilities key={document.number} disabled={ioBusy} triggerRef={menuTrigger} onChoose={openDocumentDialog} trailing={utilityTrailing} />
    <UiMessage message={notification} className="io-notification" />
    {initialNotice && notification === initialNotice.message && initialNotice.issues.length > 0 &&
      <ul className="io-notification io-import-warnings" aria-label={t('issue.importHeading')}>
        {initialNotice.issues.map((issue, index) => <li key={index} data-severity={issue.severity}>
          <strong>{t('issue.severity.warning')}</strong> · <IssueMessage issue={issue} compact /></li>)}
      </ul>}
    <PaletteDisclosure documentSession={session} initiallyOpen={sessionLayout.keys.length === 0}
      disabled={interactionActive || viewportInteractionActive}
      onNavigate={() => setDraftRevision(value => value + 1)} onCancel={placement.cancel}>
      <KeyPalette selectedPresetId={placement.appearance.preset?.id}
        placementLabel={placement.active ? placement.appearance.preset?.label : undefined} cancelPlacement={placement.cancel}
        disabled={interactionActive || viewportInteractionActive}
        legendFont={legendFont} beginPalettePointer={placement.beginPalettePointer}
        handlePresetClick={(preset, event) => { setDraftRevision(value => value + 1); placement.handlePresetClick(preset, event) }} />
    </PaletteDisclosure>
    </div>
    <div className="editor-viewport-main" inert={!!modal}>
    <div className="canvas-region">
    <svg ref={svgRef} className="editor-viewport-svg" role="img" aria-label={t('viewport.canvas', { label: effectiveLabel })}
      tabIndex={0} aria-describedby={id + '-help'}
      viewBox={[box.x, box.y, box.width, box.height].join(' ')}
      data-placement-active={placement.active} data-pan-active={viewport.interaction.kind === 'mouse-pan'} data-pan-armed={panAppearance.armed}
      data-viewport-interaction={viewport.interaction.kind} data-pointer-owner={pointerOwnership.owner.kind}
      data-canvas-touch-count={pointerOwnership.touches.length}
      data-multi-select-mode={multiSelectMode}
      data-edge-auto-pan-active={edgeAutoPan.active}
      data-edge-auto-pan-x={edgeAutoPan.velocity.x}
      data-edge-auto-pan-y={edgeAutoPan.velocity.y}
      data-touch-driver-pointer-ids={pointerOwnership.driverPointerIds.join(',')}
      data-viewport-center-x={state.centerWorld.x} data-viewport-center-y={state.centerWorld.y}
      data-viewport-pixels-per-u={state.pixelsPerU}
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
    <CanvasHud key={document.number} layout={formalLayout} selection={selection}
      multiSelectMode={multiSelectMode} toggleMultiSelect={() => setMultiSelectState({ session, enabled: !multiSelectMode })}
      busy={busy} canUndo={history.past.length > 0} canRedo={history.future.length > 0}
      undo={editor.undo} redo={editor.redo} measured={measured}
      zoomInDisabled={state.pixelsPerU >= T.maxPixelsPerU} zoomOutDisabled={state.pixelsPerU <= T.minPixelsPerU}
      zoomIn={() => zoom(T.zoomFactor)} zoomOut={() => zoom(1 / T.zoomFactor)}
      fit={fitLayout}
      canPaste={lifecycle.canPaste} duplicate={lifecycle.duplicate} copy={lifecycle.copy}
      paste={lifecycle.paste} remove={lifecycle.remove} message={lifecycle.message}
      mode={editor.transformMode} anchor={editor.anchor} setMode={editor.setTransformMode} setAnchor={editor.setAnchor}
      applyNumericResize={editor.applyNumericResize} applyNumericRotation={editor.applyNumericRotation}/>
    </div>
    </div>
    {showInspector && <KeyInspector modalBlocked={!!modal} sessionNumber={document.number} layout={formalLayout} selection={selection} issues={issues}
      interactionActive={busy} commit={editor.applyKeyProperty} draftRevision={draftRevision + document.number} lifecycleGroups={lifecycle.groupActions}
      fontPreference={fontPreference} initialTab={initialInspectorTab}
      commitBulk={editor.applyBulkKeyProperties} commitDocument={lifecycle.commitDocument} setSelection={next => editor.selectKeyIds(next.selectedKeyIds)} />}
    <div className="editor-secondary-controls" inert={!!modal}>
    {showLifecycleStatus && <output className="viewport-scale-diagnostic" aria-label={t('viewport.zoomScale')}>{state.pixelsPerU.toFixed(1)} px/u</output>}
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
      <output>{t('lifecycle.clipboard')}: {lifecycle.clipboardKind
        ? t('lifecycle.clipboardSummary', { kind: t(lifecycle.clipboardKind === 'group' ? 'lifecycle.clipboardGroup' : 'lifecycle.clipboardKeys'), keys: lifecycle.clipboardKeyCount, pastes: lifecycle.pasteCount })
        : t('lifecycle.clipboardEmpty')}</output>
      <output>Document session: {document.number} · Tags: {formalLayout.tags.length}</output>
      <output>Committed document revision: {editor.documentRevision}</output>
      <output>Keys: {formalLayout.keys.length} · Groups: {formalLayout.groups.length} · Issued IDs: {lifecycle.issuedKeyCount} keys / {lifecycle.issuedGroupCount} groups</output>
      <output>Selection: {selection.selectedKeyIds.join(', ') || 'none'} · Active: {selection.activeKeyId ?? 'none'}</output>
      <output>Placement: {placement.appearance.phase} · Paste count: {lifecycle.pasteCount} · Warnings: {issues.filter(issue => issue.severity === 'warning').length}</output>
      <details><summary>Formal key IDs and positions</summary><ul>{formalLayout.keys.map(key => <li key={key.id}>{key.id}: ({key.position.x}, {key.position.y}) · {key.rotation}° · {key.shape.primary.width} × {key.shape.primary.height}u</li>)}</ul></details>
    </div>}
    {showTouchStatus && <div className="touch-diagnostics" aria-label={t('touchDebug.aria')}>
      <output>{t('touchDebug.owner', { value: t(`touchDebug.ownerValue.${pointerOwnership.owner.kind}`) })}</output>
      <output>{t('touchDebug.touchCount', { count: pointerOwnership.touches.length })}</output>
      <output>{t('touchDebug.viewport', { value: t(`touchDebug.viewportValue.${viewport.interaction.kind}`) })}</output>
      <output>{t('touchDebug.drivers', { value: pointerOwnership.driverPointerIds.join(', ') || t('touchDebug.none') })}</output>
      <output>{t('touchDebug.viewportState', {
        x: state.centerWorld.x.toFixed(4), y: state.centerWorld.y.toFixed(4), pixelsPerU: state.pixelsPerU.toFixed(2),
      })}</output>
      <output>{t('touchDebug.multiSelect', { value: t(multiSelectMode ? 'common.on' : 'common.off') })}</output>
      <output>{t('touchDebug.edgeAutoPan', {
        value: t(edgeAutoPan.active ? 'common.on' : 'common.off'),
        x: edgeAutoPan.velocity.x.toFixed(1), y: edgeAutoPan.velocity.y.toFixed(1),
      })}</output>
      <output>{t('touchDebug.controllers', {
        move: t(`touchDebug.moveValue.${movePhase.endsWith('marquee') ? 'idle' : movePhase}`),
        marquee: t(`touchDebug.moveValue.${movePhase.endsWith('marquee') ? movePhase : 'idle'}`),
        control: t(`touchDebug.controlValue.${controlGesture.kind}`),
      })}</output>
      <output>{t('touchDebug.history', { past: history.past.length, future: history.future.length })}</output>
      <output>{t('touchDebug.revision', { revision: editor.documentRevision })}</output>
      <output>{t('touchDebug.selection', {
        ids: selection.selectedKeyIds.join(', ') || t('touchDebug.none'), active: selection.activeKeyId ?? t('touchDebug.none'),
      })}</output>
    </div>}
    <CanvasControlDescription id={id + '-help'} /></div>
  </div>
}
