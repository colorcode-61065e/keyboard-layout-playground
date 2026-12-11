import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ViewportState } from '../../core/viewport/types'
import { VIEWPORT_TOKENS as T } from '../../core/viewport/tokens'
import { clampPixelsPerU, deriveViewBox, zoomViewportAtWorldPoint } from '../../core/viewport/viewport'
import { attachPointerOwnershipCoordinator } from '../layout-editor/pointer/ownership'
import { useViewport } from '../layout-editor/viewport/useViewport'
import { computePreviewView, type PreviewBounds, type PreviewSize } from './previewView'

// Stands in for the frame until it is measured, which only a browser without ResizeObserver never does.
const UNMEASURED_FRAME: PreviewSize = { width: 640, height: 360 }
const alwaysPan = () => true

/**
 * The preview's view: fitted to the layout (computePreviewView) until the person zooms, then theirs.
 *
 * - While not zoomed, the view is fitted again whenever the layout or the frame changes. Moving the view
 *   alone does not count as zooming, so it lasts until the next change.
 * - Zooming (the buttons, the zoom card, the wheel or a pinch) keeps that zoom and the view's position
 *   through later changes, until Fit fits it again.
 * - Moving and zooming work as the Playground's "Move view" tool: one finger or the primary button drags,
 *   two fingers pinch, the wheel zooms at the pointer.
 */
export function usePreviewViewport(bounds: PreviewBounds | undefined) {
  const viewport = useViewport(undefined, undefined, undefined, { isPanTool: alwaysPan })
  const { svgRef, state, size, measured, update, getState, getTouchNavigationController } = viewport
  const frame = measured ? size : UNMEASURED_FRAME
  const fit = useMemo(() => computePreviewView(bounds, frame), [bounds, frame])
  const fitState = useMemo<ViewportState>(() => ({
    centerWorld: { x: fit.viewBox.x + fit.viewBox.width / 2, y: fit.viewBox.y + fit.viewBox.height / 2 },
    pixelsPerU: fit.pixelsPerU,
  }), [fit])

  // `synced` is the state last set from the fit; any other state came from the person.
  const [synced, setSynced] = useState<ViewportState>()
  const [zoomed, setZoomed] = useState(false)
  const moved = synced !== undefined && state !== synced
  const userZoomed = zoomed || (moved && clampPixelsPerU(state.pixelsPerU) !== clampPixelsPerU(synced.pixelsPerU))
  if (userZoomed !== zoomed) setZoomed(userZoomed)
  const [fittedTo, setFittedTo] = useState<ViewportState>()
  if (!userZoomed && fittedTo !== fitState) {
    setFittedTo(fitState)
    setSynced(fitState)
    update(fitState)
  }
  const following = !userZoomed && !moved
  // Fitted, the view is exactly the fit, even below the zoom the controls can reach.
  const viewBox = following ? fit.viewBox : deriveViewBox(state, size)
  const pixelsPerU = following ? fit.pixelsPerU : clampPixelsPerU(state.pixelsPerU)

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const coordinator = attachPointerOwnershipCoordinator(svg, window, {
      isPlacementActive: () => false,
      getMoveController: () => undefined,
      getControlController: () => undefined,
      getTouchNavigationController,
      isPanToolActive: alwaysPan,
    })
    return () => coordinator.detach()
  }, [getTouchNavigationController, svgRef])

  const zoomBy = useCallback((factor: number) => {
    const current = getState()
    update(zoomViewportAtWorldPoint(current, clampPixelsPerU(current.pixelsPerU) * factor, current.centerWorld))
  }, [getState, update])
  const reset = useCallback(() => {
    const current = getState()
    update(zoomViewportAtWorldPoint(current, T.defaultPixelsPerU, current.centerWorld))
  }, [getState, update])
  const fitToLayout = useCallback(() => {
    // Taking the current view as the last fit leaves nothing to read as a zoom, so the next render fits.
    setSynced(getState())
    setZoomed(false)
    setFittedTo(undefined)
  }, [getState])

  return {
    svgRef, viewBox, pixelsPerU, measured,
    panActive: viewport.interaction.kind === 'mouse-pan' || viewport.interaction.kind === 'touch-pan',
    percent: Math.round(pixelsPerU / T.defaultPixelsPerU * 100),
    zoomInDisabled: pixelsPerU >= T.maxPixelsPerU,
    zoomOutDisabled: pixelsPerU <= T.minPixelsPerU,
    zoomIn: () => zoomBy(T.zoomFactor),
    zoomOut: () => zoomBy(1 / T.zoomFactor),
    reset,
    fit: fitToLayout,
  }
}
