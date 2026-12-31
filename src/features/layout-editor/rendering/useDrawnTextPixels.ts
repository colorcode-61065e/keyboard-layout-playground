import { useLayoutEffect, useRef, useState } from 'react'
import { screenTextPixels } from './textPixels'

/** For an SVG that CSS sizes: its ref, and the text pixels of a viewBox of this size fitted into it, once it is laid out. */
export function useDrawnTextPixels(viewWidth: number, viewHeight: number) {
  const svg = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const element = svg.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => setSize({ width, height }))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const pixelsPerU = Math.min(size.width / viewWidth, size.height / viewHeight)
  return { svg, textPixels: pixelsPerU > 0 ? screenTextPixels(pixelsPerU) : undefined }
}
