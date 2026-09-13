import { useCallback, useEffect, useRef, useState } from 'react'
import type { ViewportSizePx, ViewportState } from '../../../core/viewport/types'
import { clampPixelsPerU, createDefaultViewport } from '../../../core/viewport/viewport'
import { attachViewportInteractions } from './interactions'

export function useViewport(initialState: ViewportState = createDefaultViewport()) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [state, setState] = useState<ViewportState>(() => ({
    centerWorld: { ...initialState.centerWorld }, pixelsPerU: clampPixelsPerU(initialState.pixelsPerU),
  }))
  // Positive placeholder only until ResizeObserver reports actual content-box size.
  const [size, setSize] = useState<ViewportSizePx>({ width: 1, height: 1 })
  const [measured, setMeasured] = useState(false)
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
    const observer = new ResizeObserver(entries => {
      const rect = entries[0]?.contentRect
      if (!rect || rect.width <= 0 || rect.height <= 0) return
      const next = { width: rect.width, height: rect.height }
      liveSize.current = next
      setSize(next)
      setMeasured(true)
    })
    observer.observe(svg)
    const detach = attachViewportInteractions({ svg, keyboard: window,
      getState: () => liveState.current, getSize: () => liveSize.current, setState: update,
      setPanAppearance: (active, armed) => setPanAppearance(old =>
        old.active === active && old.armed === armed ? old : { active, armed }) })
    return () => { observer.disconnect(); detach() }
  }, [update])
  return { svgRef, state, size, measured, update, panAppearance }
}
