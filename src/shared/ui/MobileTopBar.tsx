import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { StudioIcon, type StudioIconName } from './StudioIcon'
import { useDismiss } from './useDismiss'
import './mobile.css'

const FOCUSABLE = 'a[href], button:not(:disabled), select:not(:disabled), input:not(:disabled)'

/**
 * The bar floating at the top of a phone screen: the menu button, the page name and the page's own actions.
 * The menu opens as a card right below it over a light scrim; the button turns into a close button meanwhile.
 */
export function MobileTopBar({ title, menuOpen, onMenuOpenChange, menuTriggerRef, menu, focusItem, actions }: {
  title: string
  menuOpen: boolean
  onMenuOpenChange: (open: boolean) => void
  menuTriggerRef: RefObject<HTMLButtonElement | null>
  menu: ReactNode
  /** The `data-menu-item` that takes the focus when the menu opens, instead of the first item. */
  focusItem?: string
  actions?: ReactNode
}) {
  const { t } = useTranslation()
  const menuId = useId()
  const card = useRef<HTMLDivElement>(null)
  useDismiss(menuOpen, [card, menuTriggerRef], () => onMenuOpenChange(false), menuTriggerRef)
  useEffect(() => {
    if (!menuOpen) return
    const item = focusItem && card.current?.querySelector<HTMLElement>(`[data-menu-item="${focusItem}"]`)
    // On a low screen the item may be below the visible part of the card, so this one scrolls to it.
    if (item) item.focus()
    else card.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true })
  }, [menuOpen, focusItem])
  return <div className="mobile-top-area">
    <header className="mobile-top-bar">
      <button ref={menuTriggerRef} type="button" className="mobile-icon-button mobile-menu-button"
        data-inspector-navigation data-lifecycle-intent
        aria-label={t(menuOpen ? 'site.menu.close' : 'site.menu.open')} aria-expanded={menuOpen} aria-controls={menuId}
        onClick={() => onMenuOpenChange(!menuOpen)}><StudioIcon name={menuOpen ? 'close' : 'menu'} /></button>
      <span className="mobile-top-bar-title">{title}</span>
      {actions && <div className="mobile-top-bar-actions">{actions}</div>}
    </header>
    {menuOpen && <div className="mobile-scrim" aria-hidden="true" />}
    <div ref={card} id={menuId} className="mobile-menu-card" hidden={!menuOpen} onBlur={event => {
      const next = event.relatedTarget
      if (next instanceof Node && !card.current?.contains(next) && next !== menuTriggerRef.current) onMenuOpenChange(false)
    }}>{menu}</div>
  </div>
}

export function MenuSection({ label, children }: { label?: string; children: ReactNode }) {
  const id = useId()
  return <section className="mobile-menu-section" aria-labelledby={label ? id : undefined}>
    {label && <h2 id={id} className="mobile-menu-heading">{label}</h2>}
    <ul className="mobile-menu-list">{children}</ul>
  </section>
}

export function MenuLink({ href, icon, current, external, children }: {
  href: string; icon?: StudioIconName; current?: boolean; external?: boolean; children: ReactNode
}) {
  return <li><a className="mobile-menu-item" href={href} aria-current={current ? 'page' : undefined}
    target={external ? '_blank' : undefined} rel={external ? 'noopener noreferrer' : undefined}>
    {icon && <StudioIcon name={icon} size={20} />}<span>{children}</span>
    {external && <StudioIcon name="external" size={18} />}</a></li>
}

export function MenuButton({ icon, children, ...props }: { icon?: StudioIconName; children: ReactNode }
  & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <li><button type="button" className="mobile-menu-item mobile-menu-button-item" {...props}>
    {icon && <StudioIcon name={icon} size={20} />}<span>{children}</span></button></li>
}

/** A small popup menu anchored to a button, such as "More". */
export function PopupMenu({ label, icon = 'more', open, onOpenChange, children, className = '' }: {
  label: string
  icon?: StudioIconName
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
  className?: string
}) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  useDismiss(open, [panel, trigger], () => onOpenChange(false), trigger)
  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true })
  }, [open])
  return <div className={`mobile-popup ${className}`.trim()}>
    <button ref={trigger} type="button" className="mobile-icon-button" aria-label={label} aria-expanded={open}
      aria-controls={id} onClick={() => onOpenChange(!open)}><StudioIcon name={icon} /></button>
    <div ref={panel} id={id} className="mobile-popup-panel" hidden={!open} onBlur={event => {
      const next = event.relatedTarget
      if (next instanceof Node && !panel.current?.contains(next) && next !== trigger.current) onOpenChange(false)
    }}><ul className="mobile-menu-list">{children}</ul></div>
  </div>
}
