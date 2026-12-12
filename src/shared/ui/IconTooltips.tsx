import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import './iconTooltips.css'
import { hasEscapeLayer } from './escapeLayers'

/** How long a finger rests on an icon button before its name shows. */
export const LONG_PRESS_MS = 500
/** How long the name stays after the finger lifts. */
export const LONG_PRESS_LINGER_MS = 1500
const GAP = 8
const EDGE = 8

/** The scope attribute: icon-only buttons inside an element carrying it get a name bubble. */
export const ICON_TOOLTIP_SCOPE = 'data-icon-tooltips'

/**
 * Marks a button's text that can be hidden on a narrow screen, leaving the icon: while it is not drawn, the
 * button counts as icon-only and shows its aria-label in the bubble.
 */
export const COLLAPSIBLE_LABEL = 'data-collapsible-label'

const drawn = (element: Element) => element.getClientRects().length > 0

/**
 * An icon-only button in a scope: a button with an accessible name from aria-label and no visible text, or
 * whose only text is a collapsible label that is not drawn now. A link counts only with a collapsible label
 * (GitHub in a narrow navigation).
 */
function iconButtonAt(target: EventTarget | null): HTMLElement | undefined {
  if (!(target instanceof Element)) return undefined
  const button = target.closest<HTMLElement>('button, a[href]')
  if (!button || !button.closest(`[${ICON_TOOLTIP_SCOPE}]`) || !button.getAttribute('aria-label')) return undefined
  const collapsible = button.querySelector(`[${COLLAPSIBLE_LABEL}]`)
  if (collapsible) return drawn(collapsible) ? undefined : button
  if (button instanceof HTMLAnchorElement) return undefined
  if (button.textContent?.trim()) return undefined
  return button
}

// One instance listens at a time, the first mounted: a page can mount one per part (the navigation and the
// editor, or several editors in a showcase) without showing two bubbles.
const instances: object[] = []
const leaderListeners = new Set<() => void>()
const subscribeLeader = (listener: () => void) => { leaderListeners.add(listener); return () => { leaderListeners.delete(listener) } }
const notifyLeader = () => { for (const listener of leaderListeners) listener() }

type Shown = { button: HTMLElement; text: string; source: 'press' | 'hover' | 'focus' }

const isOpen = (button: HTMLElement) => button.getAttribute('aria-expanded') === 'true'
const inside = (rect: DOMRect, x: number, y: number) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
const focusVisible = (element: Element) => {
  try { return element.matches(':focus-visible') } catch { return false }
}

/**
 * Shows an icon-only button's name, its aria-label, in a small bubble: after a long press on touch, and on
 * hover or keyboard focus with a mouse, pen or keyboard. The bubble is hidden from assistive technology,
 * which already reads the aria-label. A long press that showed the name does not activate the button.
 * Hover and focus follow WCAG 1.4.13: Escape hides the bubble, the pointer can move onto it, and it stays
 * until the pointer or focus leaves. A button with aria-expanded="true" gets no name while it is open.
 */
export function IconTooltips() {
  const [token] = useState(() => ({}))
  useLayoutEffect(() => {
    instances.push(token)
    notifyLeader()
    return () => { instances.splice(instances.indexOf(token), 1); notifyLeader() }
  }, [token])
  const leader = useSyncExternalStore(subscribeLeader, () => instances[0] === token, () => false)
  const [shown, setShown] = useState<Shown>()
  const bubble = useRef<HTMLDivElement>(null)
  const live = useRef<Shown | undefined>(undefined)
  useLayoutEffect(() => { live.current = shown }, [shown])

  useEffect(() => {
    if (!leader) return
    let press: { pointerId: number; button: HTMLElement; timer: number; shown: boolean } | undefined
    let lingerTimer = 0
    let suppressClick = false
    let suppressTimer = 0
    const show = (next: Shown) => {
      // A button whose menu, card or popover is open already shows what it opened.
      if (isOpen(next.button)) return
      window.clearTimeout(lingerTimer)
      setShown(next)
    }
    const hide = () => { window.clearTimeout(lingerTimer); setShown(undefined) }
    const endPress = (cancelled: boolean) => {
      if (!press) return
      window.clearTimeout(press.timer)
      if (press.shown) {
        if (!cancelled) {
          // The click that follows this pointerup belongs to the long press, not to the button.
          suppressClick = true
          window.clearTimeout(suppressTimer)
          suppressTimer = window.setTimeout(() => { suppressClick = false }, 800)
        }
        if (cancelled) hide()
        else lingerTimer = window.setTimeout(hide, LONG_PRESS_LINGER_MS)
      }
      press = undefined
    }
    const pointerdown = (event: PointerEvent) => {
      const button = iconButtonAt(event.target)
      const target = event.target instanceof Node ? event.target : null
      if (live.current && !(target && (live.current.button.contains(target) || bubble.current?.contains(target)))) hide()
      if (!button || event.pointerType === 'mouse' || (button instanceof HTMLButtonElement && button.disabled)) return
      endPress(true)
      const current = { pointerId: event.pointerId, button, timer: 0, shown: false }
      current.timer = window.setTimeout(() => {
        current.shown = true
        show({ button, text: button.getAttribute('aria-label')!, source: 'press' })
      }, LONG_PRESS_MS)
      press = current
    }
    const pointermove = (event: PointerEvent) => {
      if (!press || event.pointerId !== press.pointerId) return
      // A finger that slides off the button cancels the press, and the name with it.
      if (!inside(press.button.getBoundingClientRect(), event.clientX, event.clientY)) endPress(true)
    }
    const pointerup = (event: PointerEvent) => { if (press && event.pointerId === press.pointerId) endPress(false) }
    const pointercancel = (event: PointerEvent) => { if (press && event.pointerId === press.pointerId) endPress(false) }
    const click = (event: MouseEvent) => {
      const current = live.current
      // A click that opens what the button controls can come before the attribute watcher is attached (a
      // quick hover then click): check once the click has been handled.
      if (current && event.target instanceof Node && current.button.contains(event.target)) {
        window.setTimeout(() => { if (live.current === current && isOpen(current.button)) hide() })
      }
      if (!suppressClick) return
      suppressClick = false
      event.preventDefault()
      event.stopImmediatePropagation()
    }
    const contextmenu = (event: Event) => { if (iconButtonAt(event.target)) event.preventDefault() }
    const pointerover = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      const button = iconButtonAt(event.target)
      if (button) show({ button, text: button.getAttribute('aria-label')!, source: 'hover' })
    }
    const pointerout = (event: PointerEvent) => {
      const current = live.current
      if (!current || current.source !== 'hover' || event.pointerType === 'touch') return
      const from = event.target instanceof Node ? event.target : null
      const to = event.relatedTarget instanceof Node ? event.relatedTarget : null
      const onPair = (node: Node | null) => !!node && (current.button.contains(node) || !!bubble.current?.contains(node))
      if (onPair(from) && !onPair(to)) hide()
    }
    const focusin = (event: FocusEvent) => {
      const button = iconButtonAt(event.target)
      if (button && focusVisible(button)) show({ button, text: button.getAttribute('aria-label')!, source: 'focus' })
    }
    const focusout = (event: FocusEvent) => { if (live.current?.source === 'focus' && live.current.button === event.target) hide() }
    const keydown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !live.current) return
      hide()
      // With something open, the same Escape goes on to close the thing nearest the front, wherever focus is
      // (escapeLayers). With nothing open, it only hides the name.
      if (hasEscapeLayer()) return
      event.preventDefault()
      event.stopPropagation()
    }
    const listeners = [['pointerdown', pointerdown], ['pointermove', pointermove], ['pointerup', pointerup],
      ['pointercancel', pointercancel], ['click', click], ['contextmenu', contextmenu], ['pointerover', pointerover],
      ['pointerout', pointerout], ['focusin', focusin], ['focusout', focusout], ['keydown', keydown]] as const
    for (const [type, listener] of listeners) document.addEventListener(type, listener as EventListener, true)
    return () => {
      for (const [type, listener] of listeners) document.removeEventListener(type, listener as EventListener, true)
      if (press) window.clearTimeout(press.timer)
      window.clearTimeout(lingerTimer)
      window.clearTimeout(suppressTimer)
    }
  }, [leader])

  // Above the button by 8px; below it when there is no room above, as for the top bar. Never off screen.
  useLayoutEffect(() => {
    const element = bubble.current
    if (!shown || !element) return
    const anchor = shown.button.getBoundingClientRect()
    const size = element.getBoundingClientRect()
    const below = anchor.top - GAP - size.height < EDGE
    const left = Math.min(anchor.left + anchor.width / 2 - size.width / 2, window.innerWidth - EDGE - size.width)
    element.style.top = `${below ? anchor.bottom + GAP : anchor.top - GAP - size.height}px`
    element.style.left = `${Math.max(EDGE, left)}px`
    element.dataset.placement = below ? 'below' : 'above'
    element.style.visibility = 'visible'
  }, [shown])

  // Opening what the button controls hides its name, as does the button leaving the screen (a sheet closing under it).
  useEffect(() => {
    if (!shown) return
    const closeIfOpen = () => { if (isOpen(shown.button)) setShown(undefined) }
    const opened = new MutationObserver(closeIfOpen)
    opened.observe(shown.button, { attributes: true, attributeFilter: ['aria-expanded'] })
    // A hover's state can commit after the click that opened the button: it may be open already.
    queueMicrotask(closeIfOpen)
    const check = window.setInterval(() => {
      if (!shown.button.isConnected || shown.button.closest('[hidden], [inert]')) setShown(undefined)
    }, 250)
    return () => { window.clearInterval(check); opened.disconnect() }
  }, [shown])

  if (!shown || !leader) return null
  return <div ref={bubble} key={shown.text + shown.source} className="icon-tooltip" aria-hidden="true" data-source={shown.source}
    style={{ top: 0, left: 0, visibility: 'hidden' }}>{shown.text}</div>
}
