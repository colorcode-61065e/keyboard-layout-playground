import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { commitDocument } from '../../../core/editor/documentTransaction'
import type { DocumentOperation, DocumentTransactionStatus } from '../../../core/editor/documentTransaction'
import type { GestureCommitResult } from '../../../core/editor/gesture'
import { commitKeyProperty, commitKeyProperties } from '../../../core/editor/propertyTransaction'
import type { KeyPropertyOperation, PropertyTransactionStatus } from '../../../core/editor/propertyTransaction'
import { createHistory } from '../../../core/editor/history'
import type { HistoryState } from '../../../core/editor/history'
import { reconcileSelection, selectKeys } from '../../../core/editor/selectionState'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { Bounds } from '../../../core/geometry/rect'
import type { Anchor } from '../../../core/geometry/rect'
import type { KeyGeometrySnapshot } from '../../../core/geometry/selection'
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
import { applyGeometryCommit, redoGeometry, undoGeometry } from './document'
import { attachEditorMoveInteractions } from './interactions'
import type { MoveInteractionState } from './interactions'
import { projectGeometryPreview } from './previewProjection'
import type { InteractionCancelReason } from '../pointer/cancelReason'
import type { PointerOwnershipController } from '../pointer/ownership'
import type { EdgeAutoPanStatus, LiveViewportBridge } from '../viewport/edgeAutoPan'

interface EditorGestureOptions {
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
}

const IDLE_CONTROL: ControlGestureAppearance = Object.freeze({ kind: 'idle', candidateValid: true })

export function useMoveGesture(
  svgRef: React.RefObject<SVGSVGElement | null>,
  sourceLayout: KeyboardLayout,
  initialSelection?: SelectionState,
  initialHover?: HoverTarget,
  onLayoutChange?: (layout: KeyboardLayout) => void,
  gestureOptions: EditorGestureOptions = {},
) {
  const documentSession = gestureOptions.documentSession ?? sourceLayout
  const liveSession = useRef(documentSession)
  useLayoutEffect(() => { liveSession.current = documentSession }, [documentSession])
  const externalBlocked = useRef(gestureOptions.isExternallyBlocked)
  useEffect(() => { externalBlocked.current = gestureOptions.isExternallyBlocked }, [gestureOptions.isExternallyBlocked])
  const pixelsPerU = gestureOptions.pixelsPerU ?? 64
  const initialCount = initialSelection?.selectedKeyIds.length ?? 0
  const [formalLayout, setFormalLayout] = useState(sourceLayout)
  const [formalSession, setFormalSession] = useState(documentSession)
  const [marquee, setMarqueeBounds] = useState<Bounds>()
  const [preview, setPreview] = useState<readonly KeyGeometrySnapshot[]>()
  const [history, setHistory] = useState<HistoryState>(() => createHistory())
  const [documentRevision, setDocumentRevision] = useState(0)
  const [movePhase, setStoredMovePhase] = useState<MoveInteractionState['kind']>('idle')
  const [controlGesture, setStoredControlGesture] = useState<ControlGestureAppearance>(IDLE_CONTROL)
  const [transformMode, setStoredTransformMode] = useState<TransformMode>(() =>
    normalizeTransformMode(gestureOptions.initialTransformMode ?? defaultTransformMode(initialCount), initialCount))
  const [anchor, setStoredAnchor] = useState<Anchor>(gestureOptions.initialAnchor ?? 'center')
  const [frozenControls, setFrozenControls] = useState<EditorControlVisualModel>()
  const [controlHover, setControlHover] = useState<EditorControlTarget>()
  const effectiveLayout = useMemo(() => projectGeometryPreview(formalLayout, preview), [formalLayout, preview])
  const legendFont = gestureOptions.legendFont
  const visual = useMemo(() => computeLayoutVisual(effectiveLayout, { legendFont }), [effectiveLayout, legendFont])
  const issues = useMemo(() => validateKeyboardLayout(formalLayout), [formalLayout])
  const { selection, hover, setSelection, setHover } = useEditorSelection(
    svgRef, effectiveLayout, visual.groups, initialSelection, initialHover, false)
  const computedControls = useMemo(() => computeEditorControlVisual(effectiveLayout, selection,
    transformMode, anchor, pixelsPerU), [anchor, effectiveLayout, pixelsPerU, selection, transformMode])
  const controls = frozenControls ?? computedControls

  const liveFormalLayout = useRef(formalLayout)
  const liveDocumentRevision = useRef(0)
  const liveGroups = useRef(visual.groups)
  const liveSelection = useRef(selection)
  const liveHistory = useRef(history)
  const liveControls = useRef(computedControls)
  const liveAnchor = useRef(anchor)
  const liveMovePhase = useRef<MoveInteractionState['kind']>('idle')
  const liveControlGesture = useRef<ControlGestureAppearance>(IDLE_CONTROL)
  const liveCanvasPointerDown = useRef(false)
  const moveController = useRef<ReturnType<typeof attachEditorMoveInteractions> | undefined>(undefined)
  const controlController = useRef<ReturnType<typeof attachEditorControlInteractions> | undefined>(undefined)
  const source = useRef(documentSession)
  const layoutChange = useRef(onLayoutChange)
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
  const advanceDocumentRevision = useCallback(() => {
    liveDocumentRevision.current++
    setDocumentRevision(liveDocumentRevision.current)
  }, [])

  useEffect(() => { layoutChange.current = onLayoutChange }, [onLayoutChange])
  useEffect(() => {
    liveFormalLayout.current = formalLayout
    liveGroups.current = visual.groups
    liveSelection.current = selection
    liveHistory.current = history
    liveControls.current = computedControls
    liveAnchor.current = anchor
  }, [anchor, computedControls, formalLayout, history, selection, visual.groups])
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
    liveFormalLayout.current = nextLayout
    const emptyHistory = createHistory()
    liveHistory.current = emptyHistory
    setFormalLayout(nextLayout)
    advanceDocumentRevision()
    setHistory(emptyHistory)
    setPreview(undefined)
    setMovePhase('idle')
    setControlGesture(IDLE_CONTROL)
    setFrozenControls(undefined)
    setControlHover(undefined)
    const emptySelection = selectKeys(nextLayout.keys, [])
    liveSelection.current = emptySelection
    setSelection(emptySelection, nextLayout.keys)
    setHover(undefined)
    liveCanvasPointerDown.current = false
    setStoredTransformMode(defaultTransformMode(0))
    liveAnchor.current = 'center'
    setStoredAnchor('center')
  }, [advanceDocumentRevision, setControlGesture, setMovePhase, setSelection, setHover])
  useEffect(() => {
    if (source.current === documentSession) return
    source.current = documentSession
    replaceDocument(sourceLayout)
  }, [documentSession, replaceDocument, sourceLayout])

  const finishGesture = useCallback((result: GestureCommitResult) => {
    if (liveSession.current !== documentSession) return
    const next = applyGeometryCommit(liveFormalLayout.current, liveHistory.current, result)
    if (next.layout !== liveFormalLayout.current) {
      liveFormalLayout.current = next.layout
      setFormalLayout(next.layout)
      advanceDocumentRevision()
      layoutChange.current?.(next.layout)
    }
    if (next.history !== liveHistory.current) {
      liveHistory.current = next.history
      setHistory(next.history)
    }
  }, [advanceDocumentRevision, documentSession])

  const isInteractionActive = useCallback(() => liveCanvasPointerDown.current || liveMovePhase.current !== 'idle'
    || liveControlGesture.current.kind !== 'idle' || !!externalBlocked.current?.(), [])

  const applyDocument = useCallback((operation: typeof undoGeometry | typeof redoGeometry) => {
    if (isInteractionActive()) return
    const next = operation(liveFormalLayout.current, liveHistory.current)
    const layoutChanged = next.layout !== liveFormalLayout.current
    const nextSelection = reconcileSelection(next.layout.keys, liveSelection.current)
    liveFormalLayout.current = next.layout
    liveHistory.current = next.history
    liveSelection.current = nextSelection
    setFormalLayout(next.layout)
    if (layoutChanged) advanceDocumentRevision()
    setHistory(next.history)
    setSelection(nextSelection, next.layout.keys)
    setPreview(undefined)
    layoutChange.current?.(next.layout)
    setHover(undefined)
    setControlHover(undefined)
  }, [advanceDocumentRevision, isInteractionActive, setHover, setSelection])
  const undoDocument = useCallback(() => applyDocument(undoGeometry), [applyDocument])
  const redoDocument = useCallback(() => applyDocument(redoGeometry), [applyDocument])

  // Effect order is ownership order after the viewport listener: Control, then Key/Group/Background.
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const controller = attachEditorControlInteractions({ svg, keyboard: window,
      getLayout: () => liveFormalLayout.current,
      getSelection: () => liveSelection.current,
      getAnchor: () => liveAnchor.current,
      getControls: () => liveControls.current,
      getHistory: () => liveHistory.current,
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
        if (owned) gestureOptions.pointerOwnership?.claim('control', pointerId)
        else gestureOptions.pointerOwnership?.release('control', pointerId)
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
  }, [documentSession, finishGesture, gestureOptions.pointerOwnership, redoDocument, setControlGesture, setHover, svgRef, undoDocument])

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const controller = attachEditorMoveInteractions({ svg, keyboard: window,
      getLayout: () => liveFormalLayout.current,
      getGroupAreas: () => liveGroups.current,
      getSelection: () => liveSelection.current,
      setSelection: next => { liveSelection.current = next; setSelection(next) },
      setHover,
      setPreview,
      finishGesture,
      setMovePhase,
      setMarqueeBounds,
      canStartPointer: (pointerId, pointerType, isPrimary) => pointerType === 'touch'
        ? gestureOptions.pointerOwnership?.canStartDocumentPointer(pointerId, pointerType) ?? isPrimary !== false
        : isPrimary !== false,
      getMultiSelectMode: gestureOptions.getMultiSelectMode,
      viewport: gestureOptions.viewport,
      onEdgeAutoPanChange: gestureOptions.onEdgeAutoPanChange,
      onOwnershipChange: (kind, pointerId, owned) => {
        if (owned) gestureOptions.pointerOwnership?.claim(kind, pointerId)
        else gestureOptions.pointerOwnership?.release(kind, pointerId)
      },
      isEditorFocused: () => !externalBlocked.current?.() && document.activeElement === svg })
    moveController.current = controller
    return () => {
      controller.cancel('session-replace')
      controller.detach()
      if (moveController.current === controller) moveController.current = undefined
    }
  }, [documentSession, finishGesture, gestureOptions.getMultiSelectMode, gestureOptions.onEdgeAutoPanChange,
    gestureOptions.pointerOwnership, gestureOptions.viewport, setHover, setMovePhase, setSelection, svgRef])

  const applyNumericResize = useCallback((values: { readonly width?: number; readonly height?: number }) => {
    if (isInteractionActive()) return false
    const keyId = liveSelection.current.selectedKeyIds.length === 1
      ? liveSelection.current.selectedKeyIds[0] : undefined
    if (!keyId) return false
    const result = createNumericResizeCommit(liveFormalLayout.current, keyId, values)
    finishGesture(result)
    return result.status === 'committed'
  }, [finishGesture, isInteractionActive])

  const applyNumericRotation = useCallback((deltaDegrees: number) => {
    if (isInteractionActive()) return false
    const targetKeyIds = liveSelection.current.selectedKeyIds
    if (targetKeyIds.length === 0 || transformMode === 'resize') return false
    const result = createNumericRotationCommit(liveFormalLayout.current, targetKeyIds,
      transformMode, liveAnchor.current, deltaDegrees)
    finishGesture(result)
    return result.status !== 'cancelled'
  }, [finishGesture, isInteractionActive, transformMode])

  const applyKeyProperty = useCallback((operation: KeyPropertyOperation): PropertyTransactionStatus => {
    if (externalBlocked.current?.()) return 'rejected'
    if (!canCommitKeyProperty({ canvasPointerDown: liveCanvasPointerDown.current,
      moveIdle: liveMovePhase.current === 'idle', controlIdle: liveControlGesture.current.kind === 'idle',
      selection: liveSelection.current, keyId: operation.keyId })) return 'rejected'
    const next = commitKeyProperty(liveFormalLayout.current, liveHistory.current, operation)
    if (next.layout !== liveFormalLayout.current) {
      liveFormalLayout.current = next.layout
      setFormalLayout(next.layout)
      advanceDocumentRevision()
      layoutChange.current?.(next.layout)
    }
    if (next.history !== liveHistory.current) {
      liveHistory.current = next.history
      setHistory(next.history)
    }
    return next.status
  }, [advanceDocumentRevision])

  const applyBulkKeyProperties = useCallback((operations: readonly KeyPropertyOperation[]): PropertyTransactionStatus => {
    const ids = liveSelection.current.selectedKeyIds
    if (isInteractionActive()
      || ids.length < 2 || operations.length !== ids.length
      || new Set(operations.map(operation => operation.keyId)).size !== ids.length
      || operations.some(operation => !ids.includes(operation.keyId))) return 'rejected'
    const next = commitKeyProperties(liveFormalLayout.current, liveHistory.current, operations)
    if (next.layout !== liveFormalLayout.current) {
      liveFormalLayout.current = next.layout
      setFormalLayout(next.layout)
      advanceDocumentRevision()
      layoutChange.current?.(next.layout)
    }
    if (next.history !== liveHistory.current) {
      liveHistory.current = next.history
      setHistory(next.history)
    }
    return next.status
  }, [advanceDocumentRevision, isInteractionActive])

  const applyDocumentOperation = useCallback((operation: DocumentOperation): DocumentTransactionStatus => {
    if (isInteractionActive()) return 'rejected'
    const next = commitDocument(liveFormalLayout.current, liveHistory.current, operation)
    if (next.layout !== liveFormalLayout.current) {
      const nextSelection = reconcileSelection(next.layout.keys, liveSelection.current)
      liveFormalLayout.current = next.layout
      liveSelection.current = nextSelection
      setFormalLayout(next.layout)
      advanceDocumentRevision()
      setSelection(nextSelection, next.layout.keys)
      layoutChange.current?.(next.layout)
    }
    if (next.history !== liveHistory.current) {
      liveHistory.current = next.history
      setHistory(next.history)
    }
    setHover(undefined)
    setControlHover(undefined)
    return next.status
  }, [advanceDocumentRevision, isInteractionActive, setHover, setSelection])

  const selectKeyIds = useCallback((keyIds: readonly string[]) => {
    const next = selectKeys(liveFormalLayout.current.keys, keyIds)
    liveSelection.current = next
    setSelection(next, liveFormalLayout.current.keys)
  }, [setSelection])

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
    formalLayout, formalSession, documentRevision, effectiveLayout, visual, selection, hover, movePhase, marquee, history, issues,
    transformMode, anchor, controls, controlGesture, controlHover, interactionActive,
    setTransformMode, setAnchor, applyNumericResize, applyNumericRotation, applyKeyProperty,
    applyDocumentOperation, applyBulkKeyProperties, selectKeyIds, isInteractionActive,
    replaceDocument,
    isOwnInteractionActive: () => liveCanvasPointerDown.current || liveMovePhase.current !== 'idle' || liveControlGesture.current.kind !== 'idle',
    getLayout: () => liveFormalLayout.current, getSelection: () => liveSelection.current,
    getDocumentRevision: () => liveDocumentRevision.current,
    getMoveController: () => moveController.current,
    getControlController: () => controlController.current,
    cancelMove: (reason: InteractionCancelReason) => moveController.current?.cancel(reason) ?? false,
    cancelControl: (reason: InteractionCancelReason) => controlController.current?.cancel(reason) ?? false,
    undo: undoDocument,
    redo: redoDocument,
  }
}
