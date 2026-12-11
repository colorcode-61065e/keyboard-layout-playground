import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { StudioIcon } from '../../../shared/ui/StudioIcon'
import { ZoomControl } from '../../../shared/ui/ZoomControl'
import './phone.css'

export type CanvasTool = 'select' | 'multi' | 'pan'

/** How long the description of a tool just chosen stays above the toolbar. */
export const TOOL_HINT_MS = 2500

/** Floating toolbar at the bottom left of the phone canvas: the canvas tools, then the zoom button. */
export function PhoneCanvasToolbar({ tool, setTool, busy, zoom }: {
  tool: CanvasTool
  setTool: (tool: CanvasTool) => void
  busy: boolean
  zoom: Parameters<typeof ZoomControl>[0]
}) {
  const { t } = useTranslation()
  const helpId = useId()
  // The tool just switched to, described above the toolbar for a moment; a newer switch replaces it.
  const [hint, setHint] = useState<{ tool: CanvasTool; count: number }>()
  useEffect(() => {
    if (!hint) return
    const timer = window.setTimeout(() => setHint(undefined), TOOL_HINT_MS)
    return () => window.clearTimeout(timer)
  }, [hint])
  const choose = (value: CanvasTool) => {
    if (value !== tool) setHint(current => ({ tool: value, count: (current?.count ?? 0) + 1 }))
    setTool(value)
  }
  const names = { select: t('selectionMode.select'), multi: t('selectionMode.multiSelect'), pan: t('selectionMode.pan') }
  const toolButton = (value: CanvasTool, icon: Parameters<typeof StudioIcon>[0]['name']) =>
    <button type="button" className="phone-tool-button" aria-label={names[value]} aria-pressed={tool === value} disabled={busy}
      aria-describedby={value === 'multi' ? helpId : undefined} onClick={() => choose(value)}><StudioIcon name={icon} /></button>
  return <>
  <div className="phone-tool-hint" role="status">{hint && <span key={hint.count} className="phone-tool-hint-bubble">
    <strong>{names[hint.tool]}</strong> — {t(`selectionMode.hint.${hint.tool}`)}</span>}</div>
  <div className="phone-canvas-toolbar phone-floating">
    <div className="phone-canvas-tools" role="group" aria-label={t('selectionMode.controls')}>
      {toolButton('select', 'pointer')}
      {toolButton('multi', 'multi-select')}
      {toolButton('pan', 'pan')}
      <span id={helpId} className="visually-hidden">{t('selectionMode.help')}</span>
    </div>
    <span className="phone-toolbar-divider" aria-hidden="true" />
    <ZoomControl {...zoom} />
  </div>
  </>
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
