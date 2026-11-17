import { useCallback, useEffect, useRef, useState } from 'react'
import { createHistory } from '../../../core/editor/history'
import type { HistoryState } from '../../../core/editor/history'
import type { KeyboardLayout } from '../../../core/model/layout'

export interface EditorDocumentCommit {
  readonly layout: KeyboardLayout
  readonly history: HistoryState
}

/**
 * Committed Document state of one Editor: Formal layout, History and the committed revision.
 * The live getters are current immediately after a commit, before React re-renders, so
 * pointer and keyboard handlers never read a stale Document.
 */
export function useEditorDocument(sourceLayout: KeyboardLayout, onLayoutChange?: (layout: KeyboardLayout) => void) {
  const [formalLayout, setFormalLayout] = useState(sourceLayout)
  const [history, setHistory] = useState<HistoryState>(() => createHistory())
  const [documentRevision, setDocumentRevision] = useState(0)
  const liveFormalLayout = useRef(formalLayout)
  const liveHistory = useRef(history)
  const liveDocumentRevision = useRef(0)
  const layoutChange = useRef(onLayoutChange)

  useEffect(() => { layoutChange.current = onLayoutChange }, [onLayoutChange])
  useEffect(() => {
    liveFormalLayout.current = formalLayout
    liveHistory.current = history
  }, [formalLayout, history])

  const advanceDocumentRevision = useCallback(() => {
    liveDocumentRevision.current++
    setDocumentRevision(liveDocumentRevision.current)
  }, [])

  const getLayout = useCallback(() => liveFormalLayout.current, [])
  const getHistory = useCallback(() => liveHistory.current, [])
  const getDocumentRevision = useCallback(() => liveDocumentRevision.current, [])
  const notifyLayoutChange = useCallback(() => { layoutChange.current?.(liveFormalLayout.current) }, [])

  /**
   * Adopt a transaction result. A changed layout advances the revision and notifies the owner;
   * identity-equal layout or History is left untouched. Returns whether the layout changed.
   */
  const commit = useCallback((next: EditorDocumentCommit): boolean => {
    const layoutChanged = next.layout !== liveFormalLayout.current
    if (layoutChanged) {
      liveFormalLayout.current = next.layout
      setFormalLayout(next.layout)
      advanceDocumentRevision()
      layoutChange.current?.(next.layout)
    }
    if (next.history !== liveHistory.current) {
      liveHistory.current = next.history
      setHistory(next.history)
    }
    return layoutChanged
  }, [advanceDocumentRevision])

  /** Replace the whole Document with an empty History. The owner is not notified. */
  const reset = useCallback((nextLayout: KeyboardLayout) => {
    const emptyHistory = createHistory()
    liveFormalLayout.current = nextLayout
    liveHistory.current = emptyHistory
    setFormalLayout(nextLayout)
    advanceDocumentRevision()
    setHistory(emptyHistory)
  }, [advanceDocumentRevision])

  return { formalLayout, history, documentRevision, getLayout, getHistory, getDocumentRevision,
    commit, reset, notifyLayoutChange }
}
