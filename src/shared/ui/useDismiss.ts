import { useEffect, useRef, type RefObject } from 'react'

/**
 * Closes an open popup on a pointer press outside `roots` or on Escape. Escape returns focus to
 * `returnFocus`; an outside press leaves focus where the press put it.
 */
export function useDismiss(open: boolean, roots: readonly RefObject<Element | null>[], close: () => void,
  returnFocus?: RefObject<HTMLElement | null>) {
  const live = useRef({ roots, close, returnFocus })
  useEffect(() => { live.current = { roots, close, returnFocus } })
  useEffect(() => {
    if (!open) return
    const inside = (target: EventTarget | null) => target instanceof Node
      && live.current.roots.some(root => root.current?.contains(target))
    const pointer = (event: PointerEvent) => { if (!inside(event.target)) live.current.close() }
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      event.stopPropagation()
      live.current.close()
      live.current.returnFocus?.current?.focus({ preventScroll: true })
    }
    document.addEventListener('pointerdown', pointer, true)
    // Capture: an open popup takes Escape before the sheet or page around it does.
    document.addEventListener('keydown', key, true)
    return () => {
      document.removeEventListener('pointerdown', pointer, true)
      document.removeEventListener('keydown', key, true)
    }
  }, [open])
}
