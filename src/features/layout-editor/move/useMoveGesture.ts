import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createHistory } from '../../../core/editor/history'
import type { HistoryState } from '../../../core/editor/history'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { KeyGeometrySnapshot } from '../../../core/geometry/selection'
import type { KeyboardLayout } from '../../../core/model/layout'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import type { HoverTarget } from '../selection/interactions'
import { useEditorSelection } from '../selection/useEditorSelection'
import { applyMoveCommit, redoMove, undoMove } from './document'
import { attachEditorMoveInteractions } from './interactions'
import type { MoveInteractionState } from './interactions'
import { projectMovePreview } from './previewProjection'

export function useMoveGesture(
  svgRef: React.RefObject<SVGSVGElement | null>,
  sourceLayout: KeyboardLayout,
  initialSelection?: SelectionState,
  initialHover?: HoverTarget,
  onLayoutChange?: (layout: KeyboardLayout) => void,
) {
  const [formalLayout, setFormalLayout] = useState(sourceLayout)
  const [preview, setPreview] = useState<readonly KeyGeometrySnapshot[]>()
  const [history, setHistory] = useState<HistoryState>(() => createHistory())
  const [movePhase, setMovePhase] = useState<MoveInteractionState['kind']>('idle')
  const effectiveLayout = useMemo(() => projectMovePreview(formalLayout, preview), [formalLayout, preview])
  const visual = useMemo(() => computeLayoutVisual(effectiveLayout), [effectiveLayout])
  const { selection, hover, setSelection, setHover } = useEditorSelection(
    svgRef, effectiveLayout, visual.groups, initialSelection, initialHover, false)
  const liveFormalLayout = useRef(formalLayout)
  const liveGroups = useRef(visual.groups)
  const liveSelection = useRef(selection)
  const liveHistory = useRef(history)
  const source = useRef(sourceLayout)
  const layoutChange = useRef(onLayoutChange)

  useEffect(() => { layoutChange.current = onLayoutChange }, [onLayoutChange])
  useEffect(() => {
    liveFormalLayout.current = formalLayout
    liveGroups.current = visual.groups
    liveSelection.current = selection
    liveHistory.current = history
  }, [formalLayout, history, selection, visual.groups])
  useEffect(() => {
    if (source.current === sourceLayout) return
    source.current = sourceLayout
    liveFormalLayout.current = sourceLayout
    const emptyHistory = createHistory()
    liveHistory.current = emptyHistory
    setFormalLayout(sourceLayout)
    setHistory(emptyHistory)
    setPreview(undefined)
    setMovePhase('idle')
  }, [sourceLayout])

  const finishGesture = useCallback((result: Parameters<typeof applyMoveCommit>[2]) => {
    const next = applyMoveCommit(liveFormalLayout.current, liveHistory.current, result)
    if (next.layout !== liveFormalLayout.current) {
      liveFormalLayout.current = next.layout
      setFormalLayout(next.layout)
      layoutChange.current?.(next.layout)
    }
    if (next.history !== liveHistory.current) {
      liveHistory.current = next.history
      setHistory(next.history)
    }
  }, [])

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
      isEditorFocused: () => document.activeElement === svg })
    return controller.detach
  }, [finishGesture, setHover, setSelection, svgRef])

  const applyDocument = useCallback((operation: typeof undoMove | typeof redoMove) => {
    const next = operation(liveFormalLayout.current, liveHistory.current)
    liveFormalLayout.current = next.layout
    liveHistory.current = next.history
    setFormalLayout(next.layout)
    setHistory(next.history)
    setPreview(undefined)
    layoutChange.current?.(next.layout)
  }, [])
  const undoDocument = useCallback(() => applyDocument(undoMove), [applyDocument])
  const redoDocument = useCallback(() => applyDocument(redoMove), [applyDocument])

  return {
    formalLayout, effectiveLayout, visual, selection, hover, movePhase, history,
    undo: undoDocument,
    redo: redoDocument,
  }
}
