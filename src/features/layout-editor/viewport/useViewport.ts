import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ViewportSizePx, ViewportState } from '../../../core/viewport/types'
import { clampPixelsPerU, createDefaultViewport, viewportPointToWorld } from '../../../core/viewport/viewport'
import { attachViewportInteractions } from './interactions'
import type { ViewportInteractionController, ViewportInteractionState } from './interactions'
import type { TouchNavigationCancelReason, ViewportTouchNavigationController } from '../pointer/ownership'
import { createViewportTouchNavigationController } from './touchNavigation'
import { clientPointToViewport } from './svgCoordinates'

interface ViewportOwnershipBridge {
  readonly onMousePanOwnershipChange?: (pointerId: number, owned: boolean) => boolean | void
  readonly onTouchNavigationCancelRequested?: (reason: TouchNavigationCancelReason) => void
  readonly isPanTool?: () => boolean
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
  const mouseController = useRef<ViewportInteractionController | undefined>(undefined)
  const touchController = useRef<ViewportTouchNavigationController | undefined>(undefined)
  const touchCancelRequested = useRef(ownership.onTouchNavigationCancelRequested)
  const panTool = useRef(ownership.isPanTool)
  useLayoutEffect(() => { panTool.current = ownership.isPanTool }, [ownership.isPanTool])
  useLayoutEffect(() => { touchCancelRequested.current = ownership.onTouchNavigationCancelRequested },
    [ownership.onTouchNavigationCancelRequested])
  const update = useCallback((next: ViewportState) => {
    liveState.current = next
    setState(next)
  }, [])
  const setInteraction = useCallback((next: ViewportInteractionState) => {
    liveInteraction.current = next
    setStoredInteraction(next)
  }, [])
  const getInteraction = useCallback(() => liveInteraction.current, [])
  const isInteractionActive = useCallback(() => liveInteraction.current.kind !== 'idle', [])
  const isMousePanActive = useCallback(() => liveInteraction.current.kind === 'mouse-pan', [])
  const isTouchNavigationPending = useCallback(() => liveInteraction.current.kind === 'touch-navigation-pending', [])
  const isTouchPinchActive = useCallback(() => liveInteraction.current.kind === 'touch-pinch', [])
  const isTouchPanActive = useCallback(() => liveInteraction.current.kind === 'touch-pan', [])
  const canCancelInteraction = useCallback(() => liveInteraction.current.kind !== 'idle', [])
  const cancelInteraction = useCallback((reason: TouchNavigationCancelReason = 'session-replace') => {
    if (liveInteraction.current.kind === 'mouse-pan') return mouseController.current?.cancel() ?? false
    if (liveInteraction.current.kind.startsWith('touch-')) {
      touchCancelRequested.current?.(reason)
      return true
    }
    return false
  }, [])
  const getTouchNavigationController = useCallback(() => touchController.current, [])
  const getState = useCallback(() => liveState.current, [])
  const getSize = useCallback(() => liveSize.current, [])
  const clientToViewportLocal = useCallback((client: { x: number; y: number }) => {
    const svg = svgRef.current
    return svg ? clientPointToViewport(svg, client, liveSize.current) : undefined
  }, [])
  const clientToWorld = useCallback((client: { x: number; y: number }) => {
    const local = clientToViewportLocal(client)
    return local ? viewportPointToWorld(liveState.current, liveSize.current, local) : undefined
  }, [clientToViewportLocal])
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
      const currentInteraction = liveInteraction.current
      if ((currentInteraction.kind === 'touch-pinch' || currentInteraction.kind === 'touch-pan')
        && (liveSize.current.width !== next.width || liveSize.current.height !== next.height)) {
        touchCancelRequested.current?.('viewport-resize')
      }
      liveSize.current = next
      setSize(next)
      setMeasurement({ session: documentSession, positive: true })
    })
    observer.observe(svg)
    const touch = createViewportTouchNavigationController({ svg,
      getState: () => liveState.current, getSize: () => liveSize.current, setState: update, setInteraction })
    touchController.current = touch
    const detach = attachViewportInteractions({ svg, keyboard: window,
      getState: () => liveState.current, getSize: () => liveSize.current, setState: update,
      isBlocked: () => (blocked.current?.() ?? false) || liveInteraction.current.kind.startsWith('touch-'),
      setInteraction,
      onMousePanOwnershipChange: ownership.onMousePanOwnershipChange,
      isPanTool: () => panTool.current?.() ?? false,
      setPanAppearance: (active, armed) => setPanAppearance(old =>
        old.active === active && old.armed === armed ? old : { active, armed }) })
    mouseController.current = detach
    return () => {
      live = false
      observer.disconnect()
      detach()
      touch.cancel('session-replace')
      if (mouseController.current === detach) mouseController.current = undefined
      if (touchController.current === touch) touchController.current = undefined
    }
  }, [documentSession, ownership.onMousePanOwnershipChange, setInteraction, update])
  return { svgRef, state, size, measured, update, panAppearance, interaction,
    getInteraction, isInteractionActive, isMousePanActive, isTouchNavigationPending,
    isTouchPinchActive, isTouchPanActive, canCancelInteraction, cancelInteraction, getTouchNavigationController,
    getState, getSize, clientToViewportLocal, clientToWorld,
  }
}
