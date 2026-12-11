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
  return <section ref={sheetRef} className={`floating-sheet ${className}`.trim()} role="dialog" aria-modal="false"
    aria-labelledby={headingId} hidden={!open}
    onPointerDownCapture={() => { pressedInside.current = true }}
    onClickCapture={event => {
      // A sheet that opened under a finger must not take that tap's click: only clicks whose press began
      // inside it count. Keyboard clicks (detail 0) always do.
      if (event.detail > 0 && !pressedInside.current) { event.preventDefault(); event.stopPropagation() }
      pressedInside.current = false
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
