import { useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { NavPopover } from '../../../shared/ui/NavPopover'
import { StudioIcon } from '../../../shared/ui/StudioIcon'
import { COLLAPSIBLE_LABEL } from '../../../shared/ui/IconTooltips'
import './io.css'

import { DOCUMENT_ACTION_ICONS, DOCUMENT_ACTIONS, type DocumentAction } from './documentActions'

export type { DocumentAction } from './documentActions'

/**
 * "File ▾" in the PC navigation: New, New from template, Import and Export, as the phone menu's File section
 * lists them. The menu closes on a choice, Escape, a press outside or focus moving away.
 */
export function DocumentMenu({ disabled, triggerRef, onChoose }: {
  disabled: boolean
  triggerRef: RefObject<HTMLButtonElement | null>
  onChoose: (action: DocumentAction) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return <NavPopover open={open} onOpenChange={setOpen} label={t('site.menu.file')} triggerRef={triggerRef}
    triggerClassName="site-nav-button document-menu-trigger" disabled={disabled} focusFirst panelLabel={t('site.menu.file')}
    panelClassName="document-menu-panel" triggerProps={{ 'data-inspector-navigation': '', 'data-lifecycle-intent': '' }}
    trigger={<><StudioIcon name="file" size={20} /><span {...{ [COLLAPSIBLE_LABEL]: '' }}>{t('site.menu.file')}</span>
      <StudioIcon name="chevron-down" size={18} /></>}>
    <ul className="mobile-menu-list">{DOCUMENT_ACTIONS.map(action => <li key={action}><button type="button"
      className="mobile-menu-item" data-inspector-navigation="" data-lifecycle-intent="" disabled={disabled}
      onClick={() => { setOpen(false); onChoose(action) }}><StudioIcon name={DOCUMENT_ACTION_ICONS[action]} size={20} />
      <span>{t(`document.menuItems.${action}`)}</span></button></li>)}</ul>
  </NavPopover>
}
