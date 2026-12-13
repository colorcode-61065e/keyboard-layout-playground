import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { StudioIcon } from './StudioIcon'
import { useDismiss } from './useDismiss'
import './mobile.css'

/**
 * The phone zoom button: the current zoom and a chevron. It opens a card with zoom out / zoom / zoom in, which
 * stays open for repeated presses, then "Reset to 100%" and "Fit", which close it. Pinch keeps working; this
 * is the alternative for people who cannot use two fingers (WCAG 2.5.1). `direction` is where the card opens.
 */
export function ZoomControl({ percent, direction = 'up', disabled = false, zoomInDisabled, zoomOutDisabled,
  zoomIn, zoomOut, reset, fit }: {
  percent: number
  direction?: 'up' | 'down'
  disabled?: boolean
  zoomInDisabled: boolean
  zoomOutDisabled: boolean
  zoomIn: () => void
  zoomOut: () => void
  reset: () => void
  fit: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const card = useRef<HTMLDivElement>(null)
  if (disabled && open) setOpen(false)
  useDismiss(open, [card, trigger], () => setOpen(false), trigger)
  const zoom = `${percent}%`
  const finish = (action: () => void) => { action(); setOpen(false); trigger.current?.focus({ preventScroll: true }) }
  return <div className={`zoom-control zoom-control-${direction}`}>
    <button ref={trigger} type="button" className="zoom-control-button" disabled={disabled}
      aria-label={t('viewport.zoomMenu.button', { zoom })} aria-expanded={open} aria-controls={id}
      onClick={() => setOpen(value => !value)}>
      <span>{zoom}</span><StudioIcon name={direction === 'up' ? 'chevron-up' : 'chevron-down'} size={18} /></button>
    <div ref={card} id={id} className="zoom-control-card" role="group" aria-label={t('viewport.zoomMenu.title')} hidden={!open}>
      <div className="zoom-control-steps">
        <button type="button" className="mobile-icon-button" aria-label={t('viewport.zoomOut')} disabled={zoomOutDisabled}
          onClick={zoomOut}><StudioIcon name="zoom-out" /></button>
        <output className="zoom-control-value" aria-live="polite">{zoom}</output>
        <button type="button" className="mobile-icon-button" aria-label={t('viewport.zoomIn')} disabled={zoomInDisabled}
          onClick={zoomIn}><StudioIcon name="zoom-in" /></button>
      </div>
      <ul className="mobile-menu-list">
        <li><button type="button" className="mobile-menu-item" onClick={() => finish(reset)}>
          <StudioIcon name="reset" size={20} /><span>{t('viewport.zoomMenu.reset')}</span></button></li>
        <li><button type="button" className="mobile-menu-item" onClick={() => finish(fit)}>
          <StudioIcon name="fit" size={20} /><span>{t('viewport.fit')}</span></button></li>
      </ul>
      <p className="zoom-control-hint">{t('viewport.zoomMenu.pinch')}</p>
    </div>
  </div>
}
