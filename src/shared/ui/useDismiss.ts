import { useEffect, useRef, type RefObject } from 'react'
import { ESCAPE_RANK, useEscapeLayer } from './escapeLayers'

/**
 * Closes an open popup on a pointer press outside `roots` or on Escape. Escape returns focus to
 * `returnFocus`; an outside press leaves focus where the press put it. A popup sits above the fine controls and
 * the sheets on the Escape stack, so Escape closes it before them.
 */
export function useDismiss(open: boolean, roots: readonly RefObject<Element | null>[], close: () => void,
  returnFocus?: RefObject<HTMLElement | null>) {
  const live = useRef({ roots, close })
  useEffect(() => { live.current = { roots, close } })
  useEscapeLayer(open, ESCAPE_RANK.popup, close, () => returnFocus?.current)
  useEffect(() => {
    if (!open) return
    const inside = (target: EventTarget | null) => target instanceof Node
      && live.current.roots.some(root => root.current?.contains(target))
    const pointer = (event: PointerEvent) => { if (!inside(event.target)) live.current.close() }
    document.addEventListener('pointerdown', pointer, true)
    return () => document.removeEventListener('pointerdown', pointer, true)
  }, [open])
}
