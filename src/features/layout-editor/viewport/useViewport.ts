import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ViewportSizePx, ViewportState } from '../../../core/viewport/types'
import { clampPixelsPerU, createDefaultViewport } from '../../../core/viewport/viewport'
import { attachViewportInteractions } from './interactions'

export function useViewport(initialState: ViewportState = createDefaultViewport(), documentSession?: object,
  isBlocked?: () => boolean) {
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
  const liveState = useRef(state)
  const liveSize = useRef(size)
  const update = useCallback((next: ViewportState) => {
    liveState.current = next
    setState(next)
  }, [])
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
      setPanAppearance: (active, armed) => setPanAppearance(old =>
        old.active === active && old.armed === armed ? old : { active, armed }) })
    return () => { live = false; observer.disconnect(); detach() }
  }, [documentSession, update])
  return { svgRef, state, size, measured, update, panAppearance }
}
