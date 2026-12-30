import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Phrases } from '../../../shared/ui/Phrases'
import { StudioIcon } from '../../../shared/ui/StudioIcon'
import { wholeText } from '../../../shared/ui/wholeText'
import { ZoomControl } from '../../../shared/ui/ZoomControl'
import './phone.css'

export type CanvasTool = 'select' | 'multi' | 'pan'

/** How long the description of a tool just chosen stays above the toolbar. */
export const TOOL_HINT_MS = 2500

/**
 * Floating toolbar at the bottom left of the canvas: the canvas tools, then the zoom. On a phone the zoom is a
 * button opening its card (`zoomLayout="menu"`); on a PC it is zoom out, the zoom shown, zoom in and fit, in the
 * toolbar itself (`"inline"`).
 */
export function PhoneCanvasToolbar({ tool, setTool, busy, zoom, zoomLayout = 'menu' }: {
  tool: CanvasTool
  setTool: (tool: CanvasTool) => void
  busy: boolean
  zoom: Parameters<typeof ZoomControl>[0]
  zoomLayout?: 'menu' | 'inline'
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
    <strong>{names[hint.tool]}</strong> {t(`selectionMode.hint.${hint.tool}`)}</span>}</div>
  <div className="phone-canvas-toolbar phone-floating">
    <div className="phone-canvas-tools" role="group" aria-label={t('selectionMode.controls')}>
      {toolButton('select', 'pointer')}
      {toolButton('multi', 'multi-select')}
      {toolButton('pan', 'pan')}
      <span id={helpId} className="visually-hidden">{t('selectionMode.help')}</span>
    </div>
    <span className="phone-toolbar-divider" aria-hidden="true" />
    {zoomLayout === 'menu' ? <ZoomControl {...zoom} /> : <InlineZoom {...zoom} />}
  </div>
  </>
}

/** Zoom out, the zoom shown (not a button), zoom in and fit, as the PC toolbar shows them. */
function InlineZoom({ percent, disabled = false, zoomInDisabled, zoomOutDisabled, zoomIn, zoomOut, fit }: Parameters<typeof ZoomControl>[0]) {
  const { t } = useTranslation()
  return <div className="canvas-zoom-inline" role="group" aria-label={t('viewport.controls')}>
    <button type="button" className="phone-tool-button" aria-label={t('viewport.zoomOut')} disabled={disabled || zoomOutDisabled}
      onClick={zoomOut}><StudioIcon name="zoom-out" /></button>
    <output className="canvas-zoom-value" aria-label={t('viewport.zoomScale')}>{percent}%</output>
    <button type="button" className="phone-tool-button" aria-label={t('viewport.zoomIn')} disabled={disabled || zoomInDisabled}
      onClick={zoomIn}><StudioIcon name="zoom-in" /></button>
    <button type="button" className="phone-tool-button" aria-label={t('viewport.fit')} disabled={disabled}
      onClick={fit}><StudioIcon name="fit" /></button>
  </div>
}

/** "Place 1.50u", or `text` for a set, with its cancel button, at the top centre of the canvas so it never sits under a drag. */
export function PlacementBanner({ preset, text, cancel }: { preset?: string; text?: string; cancel: () => void }) {
  const { t } = useTranslation()
  return <div className="phone-placement-banner phone-floating">
    <span role="status">{text ?? t('palette.place', { preset })}</span>
    <button type="button" aria-label={wholeText(t('palette.cancel'))} data-inspector-navigation="" data-lifecycle-intent=""
      onClick={cancel}><Phrases text={t('palette.cancel')} /></button>
  </div>
}

/**
 * The PC add-key button at the bottom right of the canvas, with its text: lavender, and the deep accent with a
 * close icon while its card is open.
 */
export function AddKeyButton({ open, disabled, onClick, buttonRef }: {
  open: boolean; disabled: boolean; onClick: () => void; buttonRef?: React.Ref<HTMLButtonElement>
}) {
  const { t } = useTranslation()
  return <button ref={buttonRef} type="button" className="editor-add-key-button" aria-expanded={open} disabled={disabled}
    data-inspector-navigation="" data-lifecycle-intent="" onClick={onClick}>
    <StudioIcon name={open ? 'close' : 'plus'} size={20} />{t('palette.add')}</button>
}

/** The add-key button at the bottom right of the canvas. */
export function AddKeyFab({ open, disabled, onClick }: { open: boolean; disabled: boolean; onClick: () => void }) {
  const { t } = useTranslation()
  return <button type="button" className="phone-add-key-fab" aria-label={t('palette.add')} aria-expanded={open}
    disabled={disabled} data-inspector-navigation="" data-lifecycle-intent="" onClick={onClick}><StudioIcon name="plus" /></button>
}
