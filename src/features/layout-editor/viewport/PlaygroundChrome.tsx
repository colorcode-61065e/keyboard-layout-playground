import { useState, type ReactNode, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { COLLAPSIBLE_LABEL } from '../../../shared/ui/IconTooltips'
import { NavPopover } from '../../../shared/ui/NavPopover'
import { StudioIcon } from '../../../shared/ui/StudioIcon'
import { DocumentMenu, type DocumentAction } from '../io/DocumentMenu'
import { ControlsCheatList } from './ControlsCheatSheet'

/**
 * The Playground's actions on a PC, in the site navigation (or, without one, above the canvas): File ▾,
 * Controls, then Undo, Redo and Paste as icon buttons, whose names show in the name bubble.
 */
export function PlaygroundNavActions({ fileDisabled, fileTriggerRef, onChoose, busy, canUndo, canRedo, undo, redo, canPaste, paste }: {
  fileDisabled: boolean
  fileTriggerRef: RefObject<HTMLButtonElement | null>
  onChoose: (action: DocumentAction) => void
  busy: boolean
  canUndo: boolean
  canRedo: boolean
  undo: () => void
  redo: () => void
  canPaste: boolean
  paste: () => void
}) {
  const { t } = useTranslation()
  const [controlsOpen, setControlsOpen] = useState(false)
  return <>
    <DocumentMenu disabled={fileDisabled} triggerRef={fileTriggerRef} onChoose={onChoose} />
    <NavPopover open={controlsOpen} onOpenChange={setControlsOpen} label={t('viewport.cheatSheet.open')}
      triggerClassName="site-nav-button controls-cheat-trigger" panelLabel={t('viewport.cheatSheet.title')}
      panelClassName="playground-controls-popover" triggerProps={{ 'data-inspector-draft-preserve': '' }}
      trigger={<><StudioIcon name="help" size={20} /><span {...{ [COLLAPSIBLE_LABEL]: '' }}>{t('viewport.cheatSheet.open')}</span></>}>
      <h2 className="playground-popover-title">{t('viewport.cheatSheet.title')}</h2>
      <div className="phone-cheat-list"><ControlsCheatList /></div>
    </NavPopover>
    <button type="button" className="site-nav-button site-nav-icon-button" aria-label={t('transform.undo')}
      disabled={busy || !canUndo} onClick={undo}><StudioIcon name="undo" /></button>
    <button type="button" className="site-nav-button site-nav-icon-button" aria-label={t('transform.redo')}
      disabled={busy || !canRedo} onClick={redo}><StudioIcon name="redo" /></button>
    <button type="button" className="site-nav-button site-nav-icon-button" aria-label={t('lifecycle.paste')}
      data-inspector-navigation="" data-lifecycle-intent="" disabled={busy || !canPaste} onClick={paste}><StudioIcon name="paste" /></button>
  </>
}

/** ⓘ "About this page" right of the product name: the same contents as the phone's About sheet, in a popover. */
export function AboutPopover({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return <NavPopover open={open} onOpenChange={setOpen} label={t('site.menu.about')}
    triggerClassName="site-nav-button site-nav-icon-button" panelLabel={t('site.menu.about')}
    panelClassName="playground-about-popover" triggerProps={{ 'data-inspector-draft-preserve': '' }}
    trigger={<StudioIcon name="info" />}>
    <h2 className="playground-popover-title">{t('site.menu.about')}</h2>
    {children}
  </NavPopover>
}
