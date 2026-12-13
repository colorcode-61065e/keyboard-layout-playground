import { useCallback, useEffect, useState } from 'react'

export type SplitOrientation = 'horizontal' | 'vertical'

export interface SplitPosition {
  readonly orientation: SplitOrientation
  /** The primary pane's share of the room left beside the grip, 0..1, kept between `min` and `max`. */
  readonly fraction: number
  readonly min: number
  readonly max: number
  readonly set: (fraction: number) => void
  /** The fraction a pointer at this client point asks for. */
  readonly fractionAt: (client: { readonly x: number; readonly y: number }) => number | undefined
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

// The position is a convenience: losing it must never break the page.
function read(key: string): number | undefined {
  try {
    const value = Number(window.localStorage.getItem(key))
    return window.localStorage.getItem(key) !== null && Number.isFinite(value) && value > 0 && value < 1 ? value : undefined
  } catch { return undefined }
}
function write(key: string, value: number) {
  try { window.localStorage.setItem(key, String(value)) } catch { /* Storage may be unavailable. */ }
}

/**
 * Where a split between two panes sits, remembered in localStorage under `storageKey`.
 *
 * `horizontal` panes sit above and below a horizontal grip (rows); `vertical` panes sit left and right of a
 * vertical grip (columns), as `aria-orientation` names the grip. Each pane keeps at least `minPx`; when the
 * container is too small for both, they share it evenly.
 *
 * Returns the callback ref for the element the two panes and the grip share (its size along the split is
 * measured), apart from the position, so the position never reads as a ref.
 */
export function useSplitPosition({ storageKey, initial, minPx, gripPx, orientation }: {
  storageKey: string
  initial: number
  minPx: number
  gripPx: number
  orientation: SplitOrientation
}): readonly [setContainer: (element: HTMLDivElement | null) => void, split: SplitPosition] {
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const [stored, setStored] = useState(() => ({ key: storageKey, value: read(storageKey) ?? initial }))
  if (stored.key !== storageKey) setStored({ key: storageKey, value: read(storageKey) ?? initial })
  const [extent, setExtent] = useState(0)
  useEffect(() => {
    const element = container
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(entries => {
      const rect = entries[0]?.contentRect
      if (rect) setExtent(orientation === 'horizontal' ? rect.height : rect.width)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [container, orientation])
  const available = Math.max(0, extent - gripPx)
  const min = available > 0 ? Math.min(.5, minPx / available) : 0
  const max = available > 0 ? Math.max(.5, 1 - minPx / available) : 1
  const fraction = clamp(stored.value, min, max)
  const set = useCallback((next: number) => {
    const value = clamp(next, min, max)
    setStored({ key: storageKey, value })
    write(storageKey, value)
  }, [max, min, storageKey])
  const fractionAt = useCallback((client: { readonly x: number; readonly y: number }) => {
    if (!container || available <= 0) return undefined
    const rect = container.getBoundingClientRect()
    const position = orientation === 'horizontal' ? client.y - rect.top : client.x - rect.left
    return (position - gripPx / 2) / available
  }, [available, container, gripPx, orientation])
  return [setContainer, { orientation, fraction, min, max, set, fractionAt }]
}
