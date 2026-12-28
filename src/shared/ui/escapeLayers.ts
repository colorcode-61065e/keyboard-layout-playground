import { useEffect, useRef } from 'react'

/**
 * How near the front each kind of open thing sits. Escape closes the open thing with the lowest rank, and
 * among equals the one opened last: one thing per press, wherever focus is.
 */
export const ESCAPE_RANK = {
  /** The name bubble of an icon-only button, while it shows. */
  tooltip: 0,
  /** The color picker and other dialogs. */
  dialog: 1,
  /** Menus, popovers, the zoom card, the add-key card. */
  popup: 2,
  /** The fine controls panel. */
  fineControls: 3,
  /** Sheets: the detail sheet and the other phone sheets. */
  sheet: 4,
} as const

interface EscapeLayer { readonly rank: number; readonly order: number; readonly close: () => void }

const layers: EscapeLayer[] = []
let opened = 0
let returning = false

function frontLayer() {
  let front: EscapeLayer | undefined
  for (const layer of layers) {
    if (!front || layer.rank < front.rank || (layer.rank === front.rank && layer.order > front.order)) front = layer
  }
  return front
}

/*
 * One listener on the document, in the bubbling phase, so whatever sits inside takes Escape first and marks it
 * handled (preventDefault): a field cancelling its edit, a gesture being cancelled, a dialog with its own
 * handling. Only an unhandled Escape closes a layer.
 */
function keydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return
  const front = frontLayer()
  if (!front) return
  event.preventDefault()
  event.stopPropagation()
  // Focus goes back to the opener during this press, or just after it (a dialog that must close first).
  returning = true
  window.setTimeout(() => { returning = false })
  front.close()
}

/**
 * Whether focus is being moved back to an opener by Escape, or by `giveFocusBack`: the name bubble does not show for it, so the next
 * Escape closes the next thing instead of only hiding a bubble the press itself brought up.
 */
export function isReturningFocus(): boolean {
  return returning
}

/** Moves the focus back to an opener as Escape does, without its name bubble, for a Close button. */
export function giveFocusBack(target: HTMLElement | SVGElement | null | undefined) {
  returning = true
  target?.focus({ preventScroll: true })
  returning = false
}

/** Registers an open thing; the returned function removes it once it closes. */
export function addEscapeLayer(rank: number, close: () => void): () => void {
  const layer = { rank, order: ++opened, close }
  layers.push(layer)
  if (layers.length === 1) document.addEventListener('keydown', keydown)
  return () => {
    const index = layers.indexOf(layer)
    if (index >= 0) layers.splice(index, 1)
    if (layers.length === 0) document.removeEventListener('keydown', keydown)
  }
}

const hidden = (element: Element) => !element.isConnected || !!element.closest('[hidden], [inert]')
  || (element as HTMLElement).matches(':disabled')

/**
 * Where focus goes back once something closes: the control that opened it. When that control has since been
 * hidden, as an item of a menu that closed on the choice, it is the button that opens that menu.
 */
export function openerToFocus(opener: Element | null | undefined): HTMLElement | undefined {
  if (!(opener instanceof HTMLElement) || opener === document.body) return undefined
  if (!hidden(opener)) return opener
  for (let container = opener.closest('[id]'); container; container = container.parentElement?.closest('[id]') ?? null) {
    const id = container.id
    const trigger = Array.from(document.querySelectorAll<HTMLElement>('[aria-controls]'))
      .find(element => element.getAttribute('aria-controls')!.split(/\s+/).includes(id) && !hidden(element))
    if (trigger) return trigger
  }
  return undefined
}

/**
 * Keeps an open thing on the Escape stack while `open`. Escape calls `close` and then moves focus to
 * `returnFocus()`, read just before closing.
 */
export function useEscapeLayer(open: boolean, rank: number, close: () => void,
  returnFocus?: () => HTMLElement | SVGElement | null | undefined) {
  const live = useRef({ close, returnFocus })
  useEffect(() => { live.current = { close, returnFocus } })
  useEffect(() => {
    if (!open) return
    return addEscapeLayer(rank, () => {
      const target = live.current.returnFocus?.()
      live.current.close()
      target?.focus({ preventScroll: true })
    })
  }, [open, rank])
}
