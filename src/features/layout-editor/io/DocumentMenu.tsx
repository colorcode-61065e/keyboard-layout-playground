import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import './io.css'

export type DocumentAction = 'new' | 'template' | 'import' | 'export'

export function DocumentMenu({ disabled, triggerRef, onChoose, onOpen, closeWhen = false }: {
  disabled: boolean
  triggerRef: RefObject<HTMLButtonElement | null>
  onChoose: (action: DocumentAction) => void
  onOpen?: () => void
  closeWhen?: boolean
}) {
  const { t } = useTranslation()
  const id = 'document-menu-' + useId()
  const root = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  if ((disabled || closeWhen) && open) setOpen(false)
  return <div ref={root} className="document-menu" onKeyDown={event => {
    if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); triggerRef.current?.focus() }
  }} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }}>
    <span className="document-menu-trigger-slot"><button ref={triggerRef} type="button" className="document-menu-trigger"
      data-inspector-navigation data-lifecycle-intent aria-label={t('document.menu')} aria-expanded={open} aria-controls={id}
      disabled={disabled} onClick={() => { if (!open) onOpen?.(); setOpen(value => !value) }}>
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M4 6h16M4 12h16M4 18h16" />
      </svg></button><span className="document-menu-tooltip" aria-hidden="true">{t('document.menu')}</span></span>
    <div id={id} className="document-menu-panel" hidden={!open}>
      {(['new', 'template', 'import', 'export'] as const).map(action => <button key={action} type="button"
        data-inspector-navigation data-lifecycle-intent disabled={disabled} onClick={() => { setOpen(false); onChoose(action) }}>
        {t(`document.menuItems.${action}`)}</button>)}
    </div>
  </div>
}
