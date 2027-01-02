import { useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { computeSelectionBounds } from '../../core/geometry/selection'
import { computeLayoutVisual } from '../../core/rendering/layoutVisual'
import { layoutItems } from '../../core/model/items'
import type { KeyboardLayout } from '../../core/model/layout'
import { spacingInU } from '../../core/io/toml/measurement'
import { LayoutArtwork } from '../layout-editor/rendering/LayoutArtwork'
import { screenTextPixels } from '../layout-editor/rendering/textPixels'
import { GridLayer } from '../layout-editor/viewport/GridLayer'
import { StudioIcon } from '../../shared/ui/StudioIcon'
import { ZoomControl } from '../../shared/ui/ZoomControl'
import { usePreviewViewport } from './usePreviewViewport'
import { PREVIEW_BACKGROUND } from './previewBackground'

export type PreviewStatus = 'ready' | 'empty' | 'error'

/**
 * The preview card: its name and the state of the text in a chip, the zoom controls at the top right (the
 * phone's zoom button, which opens its card downwards, or a row of buttons on a wider screen), the layout,
 * and, while the text is broken, a band at the bottom saying the last layout that loaded is shown.
 */
export function PreviewCard({ id, headingId, layout, stale, status, statusText, compactZoom, children }: {
  id: string
  headingId: string
  layout: KeyboardLayout | undefined
  stale: boolean
  status: PreviewStatus
  statusText: string
  compactZoom: boolean
  /** Floats over the top of the card, such as a message. */
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const keys = useMemo(() => {
    if (layout === undefined) return undefined
    const bounds = computeSelectionBounds(layoutItems(layout))
    return bounds === undefined ? undefined : { visual: computeLayoutVisual(layout), bounds }
  }, [layout])
  const { svgRef, viewBox, pixelsPerU, measured, panActive, percent, zoomInDisabled, zoomOutDisabled, zoomIn, zoomOut,
    reset, fit } = usePreviewViewport(keys?.bounds)
  // Without a layout that loaded, the grid is what an unset [editor] gives.
  const gridSpacing = layout?.editor.gridSpacing ?? spacingInU()
  const showGrid = layout?.editor.showGrid ?? true
  const zoom = { percent, disabled: !measured, zoomInDisabled, zoomOutDisabled, zoomIn, zoomOut, reset, fit }
  return <section id={id} className="toml-editor-card toml-editor-preview" aria-labelledby={headingId}>
    <svg ref={svgRef} className="toml-editor-artwork" data-stale={stale || undefined} data-pan-active={panActive || undefined}
      aria-hidden="true" focusable="false"
      viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`} preserveAspectRatio="xMidYMid meet">
      {showGrid && <GridLayer spacing={gridSpacing} pixelsPerU={pixelsPerU}
        viewBox={viewBox} background={PREVIEW_BACKGROUND} patternId="toml-editor-grid" />}
      {keys !== undefined && <g className="toml-editor-keys"><LayoutArtwork visual={keys.visual} resourceNamespace="toml-editor"
        textPixels={screenTextPixels(pixelsPerU)} /></g>}
    </svg>
    <header className="toml-editor-preview-header">
      <h2 id={headingId} className="toml-editor-card-title">{t('tomlEditor.previewLabel')}</h2>
      <p className="toml-editor-status" data-state={status} role="status">{statusText}</p>
    </header>
    <div className="toml-editor-zoom">
      {compactZoom ? <ZoomControl {...zoom} direction="down" />
        : <div className="toml-editor-zoom-row" role="group" aria-label={t('viewport.zoomMenu.title')}>
          <button type="button" aria-label={t('viewport.zoomOut')} disabled={zoom.disabled || zoom.zoomOutDisabled}
            onClick={zoom.zoomOut}><StudioIcon name="zoom-out" /></button>
          <output aria-label={t('viewport.zoomMenu.title')}>{zoom.percent}%</output>
          <button type="button" aria-label={t('viewport.zoomIn')} disabled={zoom.disabled || zoom.zoomInDisabled}
            onClick={zoom.zoomIn}><StudioIcon name="zoom-in" /></button>
          <button type="button" aria-label={t('viewport.fit')} disabled={zoom.disabled} onClick={zoom.fit}><StudioIcon name="fit" /></button>
        </div>}
    </div>
    {children}
    {stale && <p className="toml-editor-stale">{t('tomlEditor.status.stale')}</p>}
  </section>
}
