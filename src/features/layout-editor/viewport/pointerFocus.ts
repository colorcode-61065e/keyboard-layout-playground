/** Set on the canvas while a pointer press put focus there; the focus ring then stays hidden. */
export const POINTER_FOCUS_ATTRIBUTE = 'data-pointer-focus'

/**
 * Marks the canvas while focus came from a mouse, pen or touch press. A press on a key calls `svg.focus()`, which
 * Chrome treats as keyboard focus and so draws the :focus-visible ring on every click and tap. The ring is for
 * keyboard users: only focus that arrives while a press is down counts as the press's, and the mark is cleared
 * when focus leaves, so Tab back to the canvas shows the ring again.
 */
export function attachPointerFocusMark(svg: SVGSVGElement): () => void {
  const view = svg.ownerDocument.defaultView ?? window
  let pressing = false
  let releaseTimer = 0
  const mark = () => svg.setAttribute(POINTER_FOCUS_ATTRIBUTE, '')
  const press = () => {
    view.clearTimeout(releaseTimer)
    pressing = true
    if (svg.ownerDocument.activeElement === svg) mark()
  }
  // After the click that follows the release, so focus moved by that click still counts.
  const release = () => { view.clearTimeout(releaseTimer); releaseTimer = view.setTimeout(() => { pressing = false }) }
  const focus = () => { if (pressing) mark(); else svg.removeAttribute(POINTER_FOCUS_ATTRIBUTE) }
  const blur = () => svg.removeAttribute(POINTER_FOCUS_ATTRIBUTE)
  svg.addEventListener('pointerdown', press, true)
  view.addEventListener('pointerup', release, true)
  view.addEventListener('pointercancel', release, true)
  svg.addEventListener('focus', focus)
  svg.addEventListener('blur', blur)
  return () => {
    view.clearTimeout(releaseTimer)
    svg.removeEventListener('pointerdown', press, true)
    view.removeEventListener('pointerup', release, true)
    view.removeEventListener('pointercancel', release, true)
    svg.removeEventListener('focus', focus)
    svg.removeEventListener('blur', blur)
    svg.removeAttribute(POINTER_FOCUS_ATTRIBUTE)
  }
}
