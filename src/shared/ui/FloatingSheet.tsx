import { useId, useRef, type ReactNode, type RefObject } from 'react'
import { StudioIcon } from './StudioIcon'
import './mobile.css'

const TEXT_ENTRY = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])'

/**
 * A sheet floating at the bottom of a phone screen: half its height, scrolling inside, with no scrim, so the
 * canvas above stays usable. It stays mounted while closed (`hidden`) so drafts and tab state inside survive.
 */
export function FloatingSheet({ open, title, titleExtra, actions, closeLabel, onClose, children, className = '', sheetRef }: {
  open: boolean
  title: ReactNode
  titleExtra?: ReactNode
  actions?: ReactNode
  closeLabel: string
  onClose: () => void
  children: ReactNode
  className?: string
  sheetRef?: RefObject<HTMLElement | null>
}) {
  const headingId = useId()
  const pressedInside = useRef(false)
  // The control a label inside the sheet hands its click to: the browser clicks it right after the label,
  // as part of the same tap.
  const labelledControl = useRef<EventTarget | null>(null)
  return <section ref={sheetRef} className={`floating-sheet ${className}`.trim()} role="dialog" aria-modal="false"
    aria-labelledby={headingId} hidden={!open}
    onPointerDownCapture={() => { pressedInside.current = true }}
    onClickCapture={event => {
      // A sheet that opened under a finger must not take that tap's click: only clicks whose press began
      // inside it count. Keyboard clicks (detail 0) always do, and so does the click a label passes on to
      // its control, once the label's own click counted.
      const followsLabel = labelledControl.current !== null && event.target === labelledControl.current
      labelledControl.current = null
      if (event.detail > 0 && !pressedInside.current && !followsLabel) {
        event.preventDefault()
        event.stopPropagation()
        pressedInside.current = false
        return
      }
      pressedInside.current = false
      const label = event.target instanceof Element ? event.target.closest('label') : null
      if (label?.control && label.control !== event.target && !label.control.contains(event.target as Node)) labelledControl.current = label.control
    }}
    onKeyDown={event => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (event.target instanceof Element && event.target.closest(TEXT_ENTRY)) return
      event.preventDefault()
      onClose()
    }}>
    <header className="floating-sheet-header">
      <h2 id={headingId} className="floating-sheet-title">{title}</h2>
      {titleExtra}
      <div className="floating-sheet-actions">
        {actions}
        <button type="button" className="mobile-icon-button" aria-label={closeLabel} onClick={onClose}>
          <StudioIcon name="close" /></button>
      </div>
    </header>
    <div className="floating-sheet-body">{children}</div>
  </section>
}
