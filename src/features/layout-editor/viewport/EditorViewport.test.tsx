import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createDefaultLayout } from '../../../core/model/defaults'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import { LayoutArtwork } from '../rendering/LayoutArtwork'
import { screenTextPixels } from '../rendering/textPixels'
import { VIEWPORT_TOKENS } from '../../../core/viewport/tokens'
import { createShowcaseCases, PHASE_8A_FINAL_BASELINE_RENDER_TOKENS } from '../rendering/showcaseFixtures'
import { EditorViewport } from './EditorViewport'
import { GridLayer } from './GridLayer'
import { createViewportCases } from './showcaseFixtures'
import { fitViewportToBounds } from '../../../core/viewport/viewport'
import { validateKeyboardLayout } from '../../../core/validation/layout'

it('owns one SVG root, derived viewBox, separate grid / artwork / Editor overlay and screen controls', () => {
  const layout = createDefaultLayout({ name: 'Empty' })
  const svg = renderToStaticMarkup(<EditorViewport layout={layout} />)
  // Empty Documents now start with the Palette expanded: twelve keys and three parts.
  expect(svg.match(/<svg[^>]*class="editor-viewport-svg"/g)).toHaveLength(1)
  expect(svg.match(/<svg[^>]*class="key-palette-thumbnail"/g)).toHaveLength(15)
  // Every other SVG is a decorative chrome icon.
  expect(svg.match(/<svg [^>]*>/g)!.filter(tag => !tag.includes('class="editor-viewport-svg"') && !tag.includes('class="key-palette-thumbnail"'))
    .every(tag => tag.includes('aria-hidden="true"'))).toBe(true)
  expect(svg).toContain('viewBox="-0.0078125 -0.0078125 0.015625 0.015625"')
  expect(svg.match(/data-layer="world-artwork"/g)).toHaveLength(1)
  expect(svg.indexOf('data-layer="grid"')).toBeLessThan(svg.indexOf('data-layer="world-artwork"'))
  expect(svg.indexOf('data-layer="world-artwork"')).toBeLessThan(svg.indexOf('data-layer="editor-selection-overlay"'))
  expect(svg.indexOf('data-layer="editor-selection-overlay"')).toBeLessThan(svg.indexOf('data-layer="editor-control-overlay"'))
  expect(svg.indexOf('</svg>', svg.indexOf('class="editor-viewport-svg"'))).toBeLessThan(svg.indexOf('aria-label="View controls"'))
  for (const name of ['Zoom in', 'Zoom out', 'Fit layout']) {
    expect(svg).toMatch(new RegExp('<button type="button"[^>]*aria-label="' + name + '"'))
  }
  expect(svg).not.toContain('aria-label="Editor transform controls"') // No selected Key.
  expect(svg).toContain('aria-label="Undo"')
  expect(svg).toContain('aria-label="Redo"')
  expect(svg).toMatch(/<button[^>]*aria-label="Multi-select"[^>]*aria-pressed="false"/)
  expect(svg).toContain('data-multi-select-mode="false"')
})
it('showGrid=false removes the layer, preserving Artwork and controls', () => {
  const layout = createDefaultLayout({ name: 'Empty' })
  layout.editor.showGrid = false
  const markup = renderToStaticMarkup(<EditorViewport layout={layout} />)
  expect(markup).not.toContain('data-layer="grid"')
  expect(markup).toContain('data-layer="world-artwork"')
  expect(markup).toContain('aria-label="Fit layout"')
})
it('keeps standalone Phase 8A Final Baseline Artwork output byte-identical inside the wrapper', () => {
  for (const item of createShowcaseCases()) {
    const markup = renderToStaticMarkup(<EditorViewport layout={item.layout} />)
    const gridId = markup.match(/<pattern id="([^"]+)-grid"/)![1]
    const artwork = renderToStaticMarkup(<LayoutArtwork visual={computeLayoutVisual(item.layout,
      { tokens: PHASE_8A_FINAL_BASELINE_RENDER_TOKENS })} resourceNamespace={gridId}
      textPixels={screenTextPixels(VIEWPORT_TOKENS.defaultPixelsPerU)} />)
    expect(markup).toContain('<g data-layer="world-artwork">' + artwork + '</g><g data-layer="editor-selection-overlay"')
  }
})
it('renders Active / Selected / Bounds above all Artwork, including Legends, without changing Artwork output', () => {
  const item = createViewportCases()[0]
  const visual = computeLayoutVisual(item.layout)
  const artwork = renderToStaticMarkup(<LayoutArtwork visual={visual} resourceNamespace="baseline" />)
  const markup = renderToStaticMarkup(<EditorViewport layout={item.layout}
    initialSelection={{ selectedKeyIds: [item.layout.keys[0].id, item.layout.keys[1].id], activeKeyId: item.layout.keys[1].id }} />)
  expect(artwork).not.toContain('editor-selection-overlay')
  expect(markup.indexOf('data-layer="legends"')).toBeLessThan(markup.indexOf('data-layer="editor-selection-overlay"'))
  expect(markup).toContain('data-overlay-state="selected"')
  expect(markup).toContain('data-overlay-state="active"')
  expect(markup).toContain('data-overlay-selection-bounds=""')
  expect(markup.indexOf('data-layer="editor-selection-overlay"')).toBeLessThan(markup.indexOf('data-layer="editor-control-overlay"'))
  expect(markup).toContain('data-control-rotation-handle=""')
  expect(markup).toMatch(/<button[^>]*aria-label="Rotate selection"[^>]*aria-pressed="true"[^>]*><span class="transform-mode-label-full">Rotate selection<\/span>/)
})

it('shows single-key Primary resize handles and a closed precision toggle outside Artwork', () => {
  const item = createViewportCases()[0]
  const key = item.layout.keys[0]
  const markup = renderToStaticMarkup(<EditorViewport layout={item.layout}
    initialSelection={{ selectedKeyIds: [key.id], activeKeyId: key.id }} />)
  expect(markup.match(/data-control-resize-handle=/g)).toHaveLength(8)
  expect(markup).toContain('aria-pressed="true">Resize</button>')
  expect(markup).toContain('aria-expanded="false"')
  expect(markup).not.toContain('aria-label="Width in u"')
  const artworkStart = markup.indexOf('<g data-layer="world-artwork">')
  const artworkEnd = markup.indexOf('</g><g data-layer="editor-selection-overlay"', artworkStart)
  expect(markup.slice(artworkStart, artworkEnd)).not.toContain('data-control-')
})
it('keeps relative Numeric Rotation and Anchor behind the closed Rotation fine controls', () => {
  const item = createViewportCases()[0]
  const key = item.layout.keys[0]
  const rotation = renderToStaticMarkup(<EditorViewport layout={item.layout}
    initialSelection={{ selectedKeyIds: [key.id], activeKeyId: key.id }}
    initialTransformMode="rotate-individual" initialAnchor="top-left" />)
  expect(rotation).toContain('aria-pressed="true">Rotate</button>')
  expect(rotation).toContain('aria-expanded="false"')
  expect(rotation).not.toContain('aria-label="Rotate by degrees"')
  expect(rotation).not.toContain('aria-label="Rotation pivot Top left"')
  const resize = renderToStaticMarkup(<EditorViewport layout={item.layout}
    initialSelection={{ selectedKeyIds: [key.id], activeKeyId: key.id }} initialTransformMode="resize" />)
  expect(resize).not.toContain('aria-label="Rotate by degrees"')
})
it('multiple viewport instances have disjoint gradient and pattern IDs', () => {
  const item = createViewportCases()[0]
  const markup = renderToStaticMarkup(<><EditorViewport layout={item.layout} /><EditorViewport layout={item.layout} /></>)
  const ids = [...markup.matchAll(/ id="([^"]+)"/g)].map(match => match[1])
  expect(new Set(ids).size).toBe(ids.length)
})
it('measurementUnit never changes Grid geometry and renders without model mutation', () => {
  const layout = createViewportCases()[0].layout
  const before = structuredClone(layout)
  const u = renderToStaticMarkup(<EditorViewport layout={layout} />)
  expect(layout).toEqual(before)
  const mm = renderToStaticMarkup(<EditorViewport layout={{ ...layout, editor: { ...layout.editor, measurementUnit: 'mm' } }} />)
  expect(mm).toBe(u)
  expect(Object.keys(layout.editor)).not.toContain('centerWorld')
  expect(Object.keys(layout.editor)).not.toContain('pixelsPerU')
})
it('grid pattern remains origin-anchored through negative regions with a constant screen-size dot', () => {
  const markup = renderToStaticMarkup(<GridLayer spacing={{ x: .125, y: .25 }} pixelsPerU={16}
    viewBox={{ x: -20, y: -30, width: 10, height: 8 }} background="#E8E8E8" patternId="grid-test" />)
  expect(markup).toContain('<pattern id="grid-test" x="0" y="0" width="0.5" height="1" patternUnits="userSpaceOnUse" overflow="visible">')
  // 1.5 screen pixels at 16px/u on a 1x screen.
  expect(markup).toContain('<circle cx="0" cy="0" r="0.09375"')
  expect(markup).toContain('<rect x="-20" y="-30" width="10" height="8"')
  expect(markup.match(/<circle/g)).toHaveLength(1)
  expect(markup).not.toContain('<path')
})
it('fit includes rotated primary / secondary geometry and excludes visual decorations', () => {
  const layout = createViewportCases()[0].layout
  const key = { ...layout.keys[0], rotation: 90, position: { x: -3, y: -2 },
    shape: { ...layout.keys[0].shape, secondary: { offsetX: -1, offsetY: 0, width: 2, height: 3 } } }
  layout.keys = [key]
  const before = structuredClone(layout)
  const bounds = computeSelectionBounds(layout.keys)!
  const fit = fitViewportToBounds(bounds, { width: 800, height: 480 })
  expect(fit.centerWorld.x).toBeCloseTo(-4.5)
  expect(fit.centerWorld.y).toBeCloseTo(-2)
  expect(fit.pixelsPerU).toBe(96)
  expect(layout).toEqual(before)
})
it('Showcase cases are valid Internal Models', () => {
  for (const item of createViewportCases()) {
    expect(validateKeyboardLayout(item.layout).filter(issue => issue.severity === 'error')).toEqual([])
  }
})
