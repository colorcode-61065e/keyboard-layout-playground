import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react'
import { useDismiss } from './useDismiss'
import './navPopover.css'

const FOCUSABLE = 'a[href], button:not(:disabled), select:not(:disabled), input:not(:disabled)'

/**
 * A button that opens a card right below it: a menu or a short text. Escape and a press outside close it, as
 * does focus moving elsewhere. `focusFirst` moves focus into the card on opening (a menu); otherwise focus stays
 * on the button and Tab reaches the card next.
 */
export function NavPopover({ open, onOpenChange, label, triggerClassName = '', triggerRef, trigger, disabled = false,
  align = 'start', focusFirst = false, panelLabel, panelClassName = '', className = '', triggerProps, children }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The button's accessible name. Required when the button shows only an icon. */
  label?: string
  triggerClassName?: string
  triggerRef?: RefObject<HTMLButtonElement | null>
  /** What the button shows. */
  trigger: ReactNode
  disabled?: boolean
  /** Which edge of the button the card lines up with. */
  align?: 'start' | 'end'
  focusFirst?: boolean
  panelLabel: string
  panelClassName?: string
  className?: string
  triggerProps?: Record<`data-${string}`, string>
  children: ReactNode
}) {
  const id = useId()
  const ownTrigger = useRef<HTMLButtonElement>(null)
  const button = triggerRef ?? ownTrigger
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => { if (disabled && open) onOpenChange(false) }, [disabled, onOpenChange, open])
  useDismiss(open, [panel, button], () => onOpenChange(false), button)
  useEffect(() => {
    if (open && focusFirst) panel.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true })
  }, [focusFirst, open])
  return <div className={`nav-popover ${className}`.trim()} onBlur={event => {
    const next = event.relatedTarget
    if (open && next instanceof Node && !event.currentTarget.contains(next)) onOpenChange(false)
  }}>
    <button ref={button} type="button" className={triggerClassName} aria-label={label} aria-expanded={open}
      aria-controls={id} disabled={disabled} {...triggerProps} onClick={() => onOpenChange(!open)}>{trigger}</button>
    <div ref={panel} id={id} className={`nav-popover-panel nav-popover-${align} ${panelClassName}`.trim()} role="group"
      aria-label={panelLabel} hidden={!open}>{children}</div>
  </div>
}
