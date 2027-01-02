import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { commitDocument } from '../../../core/editor/documentTransaction'
import type { DocumentOperation, DocumentTransactionStatus } from '../../../core/editor/documentTransaction'
import type { GestureCommitResult } from '../../../core/editor/gesture'
import { commitKeyProperty, commitKeyProperties } from '../../../core/editor/propertyTransaction'
import type { KeyPropertyOperation, PropertyTransactionStatus } from '../../../core/editor/propertyTransaction'
import { reconcileSelection, selectKeys } from '../../../core/editor/selectionState'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { Bounds } from '../../../core/geometry/rect'
import type { Anchor } from '../../../core/geometry/rect'
import type { KeyGeometrySnapshot } from '../../../core/geometry/selection'
import { layoutItems } from '../../../core/model/items'
import type { KeyboardLayout } from '../../../core/model/layout'
import type { LegendFontRenderSpec } from '../../../core/rendering/types'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { attachEditorControlInteractions } from '../controls/interactions'
import type { ControlGestureAppearance } from '../controls/interactions'
import { computeEditorControlVisual, defaultTransformMode, normalizeTransformMode } from '../controls/controlVisual'
import { createNumericRotationCommit } from '../controls/numericRotation'
import { createNumericResizeCommit } from '../controls/numericResize'
import { canCommitKeyProperty } from '../inspector/commitGuard'
import type { EditorControlTarget, EditorControlVisualModel, TransformMode } from '../controls/types'
import type { HoverTarget } from '../selection/interactions'
import { useEditorSelection } from '../selection/useEditorSelection'
import { applyGeometryCommit, redoGeometry, undoGeometry } from '../move/document'
import { attachEditorMoveInteractions } from '../move/interactions'
import type { MoveInteractionState, MoveSnapFeedback } from '../move/interactions'
import { projectGeometryPreview, projectPropertyPreview } from '../move/previewProjection'
import type { InteractionCancelReason } from '../pointer/cancelReason'
import type { PointerOwnershipController } from '../pointer/ownership'
import type { EdgeAutoPanStatus, LiveViewportBridge } from '../viewport/edgeAutoPan'
import { useEditorDocument } from './useEditorDocument'

interface LayoutEditorOptions {
  readonly documentSession?: object
  readonly isExternallyBlocked?: () => boolean
  readonly legendFont?: LegendFontRenderSpec
  readonly pixelsPerU?: number
  readonly initialTransformMode?: TransformMode
  readonly initialAnchor?: Anchor
  readonly pointerOwnership?: Pick<PointerOwnershipController, 'claim' | 'release' | 'canStartDocumentPointer'>
  readonly getMultiSelectMode?: () => boolean
  readonly viewport?: LiveViewportBridge
  readonly onEdgeAutoPanChange?: (status: EdgeAutoPanStatus) => void
  /** A key tapped with the Select tool, without a drag (see the move interactions). Keep it stable. */
  readonly onKeyTap?: (tap: { readonly keyId: string; readonly pointerType: string; readonly wasSelected: boolean }) => void
}

const IDLE_CONTROL: ControlGestureAppearance = Object.freeze({ kind: 'idle', candidateValid: true })

/**
 * Runtime of one Layout Editor canvas: the committed Document (useEditorDocument), Selection,
 * gesture preview, transform mode, and the Control / Move pointer interactions on the SVG.
 */
export function useLayoutEditor(
  svgRef: React.RefObject<SVGSVGElement | null>,
  sourceLayout: KeyboardLayout,
  initialSelection?: SelectionState,
  initialHover?: HoverTarget,
  onLayoutChange?: (layout: KeyboardLayout) => void,
  editorOptions: LayoutEditorOptions = {},
) {
  const documentSession = editorOptions.documentSession ?? sourceLayout
  const liveSession = useRef(documentSession)
  useLayoutEffect(() => { liveSession.current = documentSession }, [documentSession])
  const externalBlocked = useRef(editorOptions.isExternallyBlocked)
  useEffect(() => { externalBlocked.current = editorOptions.isExternallyBlocked }, [editorOptions.isExternallyBlocked])
  const pixelsPerU = editorOptions.pixelsPerU ?? 64
  const initialCount = initialSelection?.selectedKeyIds.length ?? 0
  const editorDocument = useEditorDocument(sourceLayout, onLayoutChange)
  const { formalLayout, history, documentRevision, getLayout, getHistory, getDocumentRevision,
    commit, reset: resetDocument, notifyLayoutChange } = editorDocument
  const [formalSession, setFormalSession] = useState(documentSession)
  const [marquee, setMarqueeBounds] = useState<Bounds>()
  const [preview, setPreview] = useState<readonly KeyGeometrySnapshot[]>()
  const [moveSnap, setMoveSnap] = useState<MoveSnapFeedback>()
  const [movePhase, setStoredMovePhase] = useState<MoveInteractionState['kind']>('idle')
  const [controlGesture, setStoredControlGesture] = useState<ControlGestureAppearance>(IDLE_CONTROL)
  const [transformMode, setStoredTransformMode] = useState<TransformMode>(() =>
    normalizeTransformMode(editorOptions.initialTransformMode ?? defaultTransformMode(initialCount), initialCount))
  const [anchor, setStoredAnchor] = useState<Anchor>(editorOptions.initialAnchor ?? 'center')
  const [frozenControls, setFrozenControls] = useState<EditorControlVisualModel>()
  const [controlHover, setControlHover] = useState<EditorControlTarget>()
  // A Key property edit in progress (a slider being dragged): shown, not yet in the Formal Layout or History.
  // It is kept as a change to the layout, so Key properties and Document settings (such as the group opacity)
  // show the same way.
  const [propertyPreview, setPropertyPreview] = useState<{ readonly project: (layout: KeyboardLayout) => KeyboardLayout }>()
  const effectiveLayout = useMemo(() => projectGeometryPreview(propertyPreview ? propertyPreview.project(formalLayout) : formalLayout, preview),
    [formalLayout, preview, propertyPreview])
  const legendFont = editorOptions.legendFont
  const visual = useMemo(() => computeLayoutVisual(effectiveLayout, { legendFont }), [effectiveLayout, legendFont])
  const issues = useMemo(() => validateKeyboardLayout(formalLayout), [formalLayout])
  const { selection, hover, setSelection, setHover } = useEditorSelection(
    svgRef, effectiveLayout, visual.groups, initialSelection, initialHover, false)
  const computedControls = useMemo(() => computeEditorControlVisual(effectiveLayout, selection,
    transformMode, anchor, pixelsPerU), [anchor, effectiveLayout, pixelsPerU, selection, transformMode])
  const controls = frozenControls ?? computedControls

  const liveGroups = useRef(visual.groups)
  const liveSelection = useRef(selection)
  const liveControls = useRef(computedControls)
  const liveAnchor = useRef(anchor)
  const liveMovePhase = useRef<MoveInteractionState['kind']>('idle')
  const liveControlGesture = useRef<ControlGestureAppearance>(IDLE_CONTROL)
  const liveCanvasPointerDown = useRef(false)
  const moveController = useRef<ReturnType<typeof attachEditorMoveInteractions> | undefined>(undefined)
  const controlController = useRef<ReturnType<typeof attachEditorControlInteractions> | undefined>(undefined)
  const source = useRef(documentSession)
  const selectionSignature = selection.selectedKeyIds.join('\u0000')
  const previousSelectionSignature = useRef(selectionSignature)

  const setMovePhase = useCallback((phase: MoveInteractionState['kind']) => {
    liveMovePhase.current = phase
    setStoredMovePhase(phase)
  }, [])
  const setControlGesture = useCallback((appearance: ControlGestureAppearance) => {
    liveControlGesture.current = appearance
    setStoredControlGesture(appearance)
  }, [])
  const setTransformMode = useCallback((mode: TransformMode) => {
    const normalized = normalizeTransformMode(mode, liveSelection.current.selectedKeyIds.length)
    setStoredTransformMode(normalized)
    setControlHover(undefined)
  }, [])
  const setAnchor = useCallback((next: Anchor) => {
    liveAnchor.current = next
    setStoredAnchor(next)
    setControlHover(undefined)
  }, [])

  useEffect(() => {
    liveGroups.current = visual.groups
    liveSelection.current = selection
    liveControls.current = computedControls
    liveAnchor.current = anchor
  }, [anchor, computedControls, selection, visual.groups])
  useEffect(() => {
    if (previousSelectionSignature.current === selectionSignature) return
    previousSelectionSignature.current = selectionSignature
    setStoredTransformMode(defaultTransformMode(selection.selectedKeyIds.length))
    liveAnchor.current = 'center'
    setStoredAnchor('center')
    setControlHover(undefined)
  }, [selection.selectedKeyIds.length, selectionSignature])
  const replaceDocument = useCallback((nextLayout: KeyboardLayout) => {
    setFormalSession(liveSession.current)
    resetDocument(nextLayout)
    setPreview(undefined)
    setMoveSnap(undefined)
    setPropertyPreview(undefined)
    setMovePhase('idle')
    setControlGesture(IDLE_CONTROL)
    setFrozenControls(undefined)
    setControlHover(undefined)
    const emptySelection = selectKeys(layoutItems(nextLayout), [])
    liveSelection.current = emptySelection
    setSelection(emptySelection, layoutItems(nextLayout))
    setHover(undefined)
    liveCanvasPointerDown.current = false
    setStoredTransformMode(defaultTransformMode(0))
    liveAnchor.current = 'center'
    setStoredAnchor('center')
  }, [resetDocument, setControlGesture, setMovePhase, setSelection, setHover])
  useEffect(() => {
    if (source.current === documentSession) return
    source.current = documentSession
    replaceDocument(sourceLayout)
  }, [documentSession, replaceDocument, sourceLayout])

  const finishGesture = useCallback((result: GestureCommitResult) => {
    if (liveSession.current !== documentSession) return
    commit(applyGeometryCommit(getLayout(), getHistory(), result))
  }, [commit, documentSession, getHistory, getLayout])

  const isInteractionActive = useCallback(() => liveCanvasPointerDown.current || liveMovePhase.current !== 'idle'
    || liveControlGesture.current.kind !== 'idle' || !!externalBlocked.current?.(), [])

  const applyHistoryStep = useCallback((operation: typeof undoGeometry | typeof redoGeometry) => {
    if (isInteractionActive()) return
    const next = operation(getLayout(), getHistory())
    const nextSelection = reconcileSelection(layoutItems(next.layout), liveSelection.current)
    const layoutChanged = commit(next)
    liveSelection.current = nextSelection
    setSelection(nextSelection, layoutItems(next.layout))
    setPreview(undefined)
    // Undo / Redo reports the resulting layout even when the History had nothing to apply.
    if (!layoutChanged) notifyLayoutChange()
    setHover(undefined)
    setControlHover(undefined)
  }, [commit, getHistory, getLayout, isInteractionActive, notifyLayoutChange, setHover, setSelection])
  const undoDocument = useCallback(() => applyHistoryStep(undoGeometry), [applyHistoryStep])
  const redoDocument = useCallback(() => applyHistoryStep(redoGeometry), [applyHistoryStep])

  // Effect order is ownership order after the viewport listener: Control, then Key/Group/Background.
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const controller = attachEditorControlInteractions({ svg, keyboard: window,
      getLayout,
      getSelection: () => liveSelection.current,
      getAnchor: () => liveAnchor.current,
      getControls: () => liveControls.current,
      getHistory,
      isMoveBlocked: () => liveMovePhase.current !== 'idle' || !!externalBlocked.current?.(),
      setHover,
      setPreview,
      setFrozenControls,
      setControlHover,
      setAppearance: setControlGesture,
      finishGesture,
      undo: undoDocument,
      redo: redoDocument,
      onOwnershipChange: (pointerId, owned) => {
        if (owned) editorOptions.pointerOwnership?.claim('control', pointerId)
        else editorOptions.pointerOwnership?.release('control', pointerId)
      },
      isEditorFocused: () => {
        if (externalBlocked.current?.()) return false
        const container = svg.closest('.editor-viewport')
        return document.activeElement === svg || !!container?.contains(document.activeElement)
      } })
    controlController.current = controller
    return () => {
      controller.cancel('session-replace')
      controller.detach()
      if (controlController.current === controller) controlController.current = undefined
    }
  }, [documentSession, editorOptions.pointerOwnership, finishGesture, getHistory, getLayout, redoDocument,
    setControlGesture, setHover, svgRef, undoDocument])

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const controller = attachEditorMoveInteractions({ svg, keyboard: window,
      getLayout,
      getGroupAreas: () => liveGroups.current,
      getSelection: () => liveSelection.current,
      setSelection: next => { liveSelection.current = next; setSelection(next) },
      setHover,
      setPreview,
      setSnapFeedback: setMoveSnap,
      finishGesture,
      setMovePhase,
      setMarqueeBounds,
      canStartPointer: (pointerId, pointerType, isPrimary) => pointerType === 'touch'
        ? editorOptions.pointerOwnership?.canStartDocumentPointer(pointerId, pointerType) ?? isPrimary !== false
        : isPrimary !== false,
      getMultiSelectMode: editorOptions.getMultiSelectMode,
      viewport: editorOptions.viewport,
      onEdgeAutoPanChange: editorOptions.onEdgeAutoPanChange,
      onKeyTap: editorOptions.onKeyTap,
      onOwnershipChange: (kind, pointerId, owned) => {
        if (owned) editorOptions.pointerOwnership?.claim(kind, pointerId)
        else editorOptions.pointerOwnership?.release(kind, pointerId)
      },
      isEditorFocused: () => !externalBlocked.current?.() && document.activeElement === svg })
    moveController.current = controller
    return () => {
      controller.cancel('session-replace')
      controller.detach()
      if (moveController.current === controller) moveController.current = undefined
    }
  }, [documentSession, editorOptions.getMultiSelectMode, editorOptions.onEdgeAutoPanChange, editorOptions.onKeyTap,
    editorOptions.pointerOwnership, editorOptions.viewport, finishGesture, getLayout, setHover, setMovePhase,
    setSelection, svgRef])

  const applyNumericResize = useCallback((values: { readonly width?: number; readonly height?: number }) => {
    if (isInteractionActive()) return false
    const keyId = liveSelection.current.selectedKeyIds.length === 1
      ? liveSelection.current.selectedKeyIds[0] : undefined
    if (!keyId) return false
    const result = createNumericResizeCommit(getLayout(), keyId, values)
    finishGesture(result)
    return result.status === 'committed'
  }, [finishGesture, getLayout, isInteractionActive])

  const applyNumericRotation = useCallback((deltaDegrees: number) => {
    if (isInteractionActive()) return false
    const targetKeyIds = liveSelection.current.selectedKeyIds
    if (targetKeyIds.length === 0 || transformMode === 'resize') return false
    const result = createNumericRotationCommit(getLayout(), targetKeyIds,
      transformMode, liveAnchor.current, deltaDegrees)
    finishGesture(result)
    return result.status !== 'cancelled'
  }, [finishGesture, getLayout, isInteractionActive, transformMode])

  const applyKeyProperty = useCallback((operation: KeyPropertyOperation): PropertyTransactionStatus => {
    // Whatever the outcome, an edit in progress ends here: committed, or shown no more.
    setPropertyPreview(undefined)
    if (externalBlocked.current?.()) return 'rejected'
    if (!canCommitKeyProperty({ canvasPointerDown: liveCanvasPointerDown.current,
      moveIdle: liveMovePhase.current === 'idle', controlIdle: liveControlGesture.current.kind === 'idle',
      selection: liveSelection.current, keyId: operation.keyId })) return 'rejected'
    const next = commitKeyProperty(getLayout(), getHistory(), operation)
    commit(next)
    return next.status
  }, [commit, getHistory, getLayout])

  /**
   * Shows a Key property edit in progress on the canvas, for one Key or several, or stops showing it
   * (`undefined`). A commit ends it.
   */
  const previewKeyProperty = useCallback((operations: KeyPropertyOperation | readonly KeyPropertyOperation[] | undefined) => {
    if (operations !== undefined && externalBlocked.current?.()) return
    setPropertyPreview(operations === undefined ? undefined : { project: layout => projectPropertyPreview(layout, operations) })
  }, [])
  /** Shows a Document setting being changed (a slider being dragged), or stops showing it. A commit ends it. */
  const previewDocument = useCallback((operation: DocumentOperation | undefined) => {
    if (operation !== undefined && externalBlocked.current?.()) return
    setPropertyPreview(operation === undefined ? undefined : { project: layout => {
      try { return operation.update(layout) } catch { return layout }
    } })
  }, [])

  const applyBulkKeyProperties = useCallback((operations: readonly KeyPropertyOperation[]): PropertyTransactionStatus => {
    setPropertyPreview(undefined)
    const ids = liveSelection.current.selectedKeyIds
    if (isInteractionActive()
      || ids.length < 2 || operations.length !== ids.length
      || new Set(operations.map(operation => operation.keyId)).size !== ids.length
      || operations.some(operation => !ids.includes(operation.keyId))) return 'rejected'
    const next = commitKeyProperties(getLayout(), getHistory(), operations)
    commit(next)
    return next.status
  }, [commit, getHistory, getLayout, isInteractionActive])

  const applyDocumentOperation = useCallback((operation: DocumentOperation): DocumentTransactionStatus => {
    setPropertyPreview(undefined)
    if (isInteractionActive()) return 'rejected'
    const next = commitDocument(getLayout(), getHistory(), operation)
    if (commit(next)) {
      const nextSelection = reconcileSelection(layoutItems(next.layout), liveSelection.current)
      liveSelection.current = nextSelection
      setSelection(nextSelection, layoutItems(next.layout))
    }
    setHover(undefined)
    setControlHover(undefined)
    return next.status
  }, [commit, getHistory, getLayout, isInteractionActive, setHover, setSelection])

  const selectKeyIds = useCallback((keyIds: readonly string[]) => {
    const items = layoutItems(getLayout())
    const next = selectKeys(items, keyIds)
    liveSelection.current = next
    setSelection(next, items)
  }, [getLayout, setSelection])

  // SVG focus occurs before the move controller updates Selection. Guard that blur window so an old field cannot commit.
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const mark = () => { liveCanvasPointerDown.current = true }
    const clear = () => { liveCanvasPointerDown.current = false }
    window.addEventListener('blur', clear)
    svg.addEventListener('pointerdown', mark, true)
    svg.addEventListener('pointerup', clear, true)
    svg.addEventListener('pointercancel', clear, true)
    svg.addEventListener('lostpointercapture', clear, true)
    return () => {
      window.removeEventListener('blur', clear)
      svg.removeEventListener('pointerdown', mark, true)
      svg.removeEventListener('pointerup', clear, true)
      svg.removeEventListener('pointercancel', clear, true)
      svg.removeEventListener('lostpointercapture', clear, true)
      clear()
    }
  }, [svgRef])

  const interactionActive = movePhase !== 'idle' || controlGesture.kind !== 'idle'
  return {
    formalLayout, formalSession, documentRevision, effectiveLayout, visual, selection, hover, movePhase, marquee, moveSnap, history, issues,
    transformMode, anchor, controls, controlGesture, controlHover, interactionActive,
    setTransformMode, setAnchor, applyNumericResize, applyNumericRotation, applyKeyProperty, previewKeyProperty, previewDocument,
    applyDocumentOperation, applyBulkKeyProperties, selectKeyIds, isInteractionActive,
    replaceDocument,
    isOwnInteractionActive: () => liveCanvasPointerDown.current || liveMovePhase.current !== 'idle' || liveControlGesture.current.kind !== 'idle',
    getLayout, getSelection: () => liveSelection.current,
    getDocumentRevision,
    getMoveController: () => moveController.current,
    getControlController: () => controlController.current,
    cancelMove: (reason: InteractionCancelReason) => moveController.current?.cancel(reason) ?? false,
    cancelControl: (reason: InteractionCancelReason) => controlController.current?.cancel(reason) ?? false,
    undo: undoDocument,
    redo: redoDocument,
  }
}
