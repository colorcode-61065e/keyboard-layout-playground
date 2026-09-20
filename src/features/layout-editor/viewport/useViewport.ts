import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ViewportSizePx, ViewportState } from '../../../core/viewport/types'
import { clampPixelsPerU, createDefaultViewport } from '../../../core/viewport/viewport'
import { attachViewportInteractions } from './interactions'
import type { ViewportInteractionState } from './interactions'

interface ViewportOwnershipBridge {
  readonly onMousePanOwnershipChange?: (pointerId: number, owned: boolean) => void
}

export function useViewport(initialState: ViewportState = createDefaultViewport(), documentSession?: object,
  isBlocked?: () => boolean, ownership: ViewportOwnershipBridge = {}) {
  const blocked = useRef(isBlocked)
  useLayoutEffect(() => { blocked.current = isBlocked }, [isBlocked])
  const svgRef = useRef<SVGSVGElement>(null)
  const [state, setState] = useState<ViewportState>(() => ({
    centerWorld: { ...initialState.centerWorld }, pixelsPerU: clampPixelsPerU(initialState.pixelsPerU),
  }))
  // Positive placeholder only until ResizeObserver reports actual content-box size.
  const [size, setSize] = useState<ViewportSizePx>({ width: 1, height: 1 })
  const [measurement, setMeasurement] = useState({ session: documentSession, positive: false })
  const measured = measurement.session === documentSession && measurement.positive
  const [panAppearance, setPanAppearance] = useState({ active: false, armed: false })
  const [interaction, setStoredInteraction] = useState<ViewportInteractionState>({ kind: 'idle' })
  const liveInteraction = useRef<ViewportInteractionState>({ kind: 'idle' })
  const liveState = useRef(state)
  const liveSize = useRef(size)
  const update = useCallback((next: ViewportState) => {
    liveState.current = next
    setState(next)
  }, [])
  const setInteraction = useCallback((next: ViewportInteractionState) => {
    liveInteraction.current = next
    setStoredInteraction(next)
  }, [])
  const setTouchNavigationPending = useCallback((active: boolean) => {
    const current = liveInteraction.current
    if (active) {
      if (current.kind === 'idle' || current.kind === 'touch-navigation-pending') {
        setInteraction({ kind: 'touch-navigation-pending' })
      }
    } else if (current.kind === 'touch-navigation-pending') setInteraction({ kind: 'idle' })
  }, [setInteraction])
  const getInteraction = useCallback(() => liveInteraction.current, [])
  const isInteractionActive = useCallback(() => liveInteraction.current.kind !== 'idle', [])
  const isMousePanActive = useCallback(() => liveInteraction.current.kind === 'mouse-pan', [])
  const isTouchNavigationPending = useCallback(() => liveInteraction.current.kind === 'touch-navigation-pending', [])
  const canCancelInteraction = useCallback(() => liveInteraction.current.kind === 'mouse-pan', [])
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    let live = true
    const observer = new ResizeObserver(entries => {
      if (!live) return
      const rect = entries[0]?.contentRect
      if (!rect || rect.width <= 0 || rect.height <= 0) {
        setMeasurement({ session: documentSession, positive: false })
        return
      }
      const next = { width: rect.width, height: rect.height }
      liveSize.current = next
      setSize(next)
      setMeasurement({ session: documentSession, positive: true })
    })
    observer.observe(svg)
    const detach = attachViewportInteractions({ svg, keyboard: window,
      getState: () => liveState.current, getSize: () => liveSize.current, setState: update,
      isBlocked: () => blocked.current?.() ?? false,
      setInteraction,
      onMousePanOwnershipChange: ownership.onMousePanOwnershipChange,
      setPanAppearance: (active, armed) => setPanAppearance(old =>
        old.active === active && old.armed === armed ? old : { active, armed }) })
    return () => { live = false; observer.disconnect(); detach() }
  }, [documentSession, ownership.onMousePanOwnershipChange, setInteraction, update])
  return { svgRef, state, size, measured, update, panAppearance, interaction,
    setTouchNavigationPending,
    getInteraction, isInteractionActive, isMousePanActive, isTouchNavigationPending, canCancelInteraction,
  }
}
