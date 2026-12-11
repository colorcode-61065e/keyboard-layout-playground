import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { StudioIcon } from '../../../shared/ui/StudioIcon'
import { ZoomControl } from '../../../shared/ui/ZoomControl'
import './phone.css'

export type CanvasTool = 'select' | 'multi' | 'pan'

/** Floating toolbar at the bottom left of the phone canvas: the canvas tools, then the zoom button. */
export function PhoneCanvasToolbar({ tool, setTool, busy, zoom }: {
  tool: CanvasTool
  setTool: (tool: CanvasTool) => void
  busy: boolean
  zoom: Parameters<typeof ZoomControl>[0]
}) {
  const { t } = useTranslation()
  const helpId = useId()
  const toolButton = (value: CanvasTool, label: string, icon: Parameters<typeof StudioIcon>[0]['name']) =>
    <button type="button" className="phone-tool-button" aria-label={label} aria-pressed={tool === value} disabled={busy}
      aria-describedby={value === 'multi' ? helpId : undefined} onClick={() => setTool(value)}><StudioIcon name={icon} /></button>
  return <div className="phone-canvas-toolbar phone-floating">
    <div className="phone-canvas-tools" role="group" aria-label={t('selectionMode.controls')}>
      {toolButton('select', t('selectionMode.select'), 'pointer')}
      {toolButton('multi', t('selectionMode.multiSelect'), 'multi-select')}
      {toolButton('pan', t('selectionMode.pan'), 'pan')}
      <span id={helpId} className="visually-hidden">{t('selectionMode.help')}</span>
    </div>
    <span className="phone-toolbar-divider" aria-hidden="true" />
    <ZoomControl {...zoom} />
  </div>
}

/** "Place 1.50u" with its cancel button, at the top centre of the canvas so it never sits under a drag. */
export function PlacementBanner({ preset, cancel }: { preset: string; cancel: () => void }) {
  const { t } = useTranslation()
  return <div className="phone-placement-banner phone-floating">
    <span role="status">{t('palette.place', { preset })}</span>
    <button type="button" data-inspector-navigation="" data-lifecycle-intent="" onClick={cancel}>{t('palette.cancel')}</button>
  </div>
}

/** The add-key button at the bottom right of the canvas. */
export function AddKeyFab({ open, disabled, onClick }: { open: boolean; disabled: boolean; onClick: () => void }) {
  const { t } = useTranslation()
  return <button type="button" className="phone-add-key-fab" aria-label={t('palette.add')} aria-expanded={open}
    disabled={disabled} data-inspector-navigation="" data-lifecycle-intent="" onClick={onClick}><StudioIcon name="plus" /></button>
}
