import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { LayoutArtwork } from '../rendering/LayoutArtwork'
import { EditorSelectionOverlay } from './EditorSelectionOverlay'

function render(selection: { selectedKeyIds: string[]; activeKeyId?: string }, hover?: { type: 'key'; keyId: string }) {
  const layout = createDefaultLayout({ name: 'React overlay' })
  const iso = createDefaultKey({ id: 'iso', position: { x: -1, y: 0 }, primary: { width: 1.25, height: 2 } })
  iso.shape.secondary = { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }
  const other = { ...createDefaultKey({ id: 'other', position: { x: 3, y: 0 }, primary: { width: 1, height: 1 } }), rotation: 15 }
  layout.keys = [iso, other]
  const visual = computeLayoutVisual(layout)
  return {
    artwork: renderToStaticMarkup(<LayoutArtwork visual={visual} resourceNamespace="test" />),
    overlay: renderToStaticMarkup(<EditorSelectionOverlay layout={layout} groups={visual.groups}
      selection={selection} hover={hover} pixelsPerU={64} />),
  }
}
it('keeps Artwork independent and renders overlay as a separate pointer-transparent layer', () => {
  const { artwork, overlay } = render({ selectedKeyIds: ['iso'], activeKeyId: 'iso' })
  expect(artwork).not.toContain('editor-selection-overlay')
  expect(overlay).toContain('data-layer="editor-selection-overlay" pointer-events="none"')
  expect(overlay).toContain('data-overlay-state="active"')
})
it('renders hover, selection, active and bounds without duplicate Key outlines', () => {
  const { overlay } = render({ selectedKeyIds: ['iso', 'other'], activeKeyId: 'other' }, { type: 'key', keyId: 'iso' })
  expect(overlay.match(/data-overlay-key-id=/g)).toHaveLength(2)
  expect(overlay.match(/data-overlay-state="selected"/g)).toHaveLength(1)
  expect(overlay.match(/data-overlay-state="active"/g)).toHaveLength(1)
  expect(overlay).not.toContain('data-overlay-state="hover"')
  expect(overlay).toContain('data-overlay-selection-bounds=""')
  expect(overlay).toContain('stroke-dasharray="0.078125 0.0625"')
})
it('hides bounds for one Key and shows a compound Formal silhouette path', () => {
  const { overlay } = render({ selectedKeyIds: ['iso'], activeKeyId: 'iso' })
  expect(overlay).not.toContain('data-overlay-selection-bounds')
  expect(overlay).toContain('data-overlay-key-id="iso"')
  expect(overlay).toContain('d="M -0.25 0 L -0.25 0 Q -0.25 0 -0.25 0 L 1.25 0')
  expect(overlay).toContain('L 0 2 Q 0 2 0 2 L 0 1 Q 0 1 0 1 L -0.25 1')
})
it('renders an unselected hover outline', () => {
  const { overlay } = render({ selectedKeyIds: [] }, { type: 'key', keyId: 'other' })
  expect(overlay.match(/data-overlay-key-id=/g)).toHaveLength(1)
  expect(overlay).toContain('data-overlay-state="hover"')
  expect(overlay).toContain('stroke="var(--ij-color-text-subtle)"')
})
it('renders Group hover from GroupVisual bounds without adding it to Artwork geometry', () => {
  const layout = createDefaultLayout({ name: 'Group hover' })
  const key = createDefaultKey({ id: 'group-key', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
  key.groupId = 'group-1'
  layout.keys = [key]
  layout.groups = [{ id: 'group-1', name: 'Group', color: '#6655AA' }]
  const visual = computeLayoutVisual(layout)
  const overlay = renderToStaticMarkup(<EditorSelectionOverlay layout={layout} groups={visual.groups}
    selection={{ selectedKeyIds: [] }} hover={{ type: 'group', groupId: 'group-1' }} pixelsPerU={64} />)
  expect(overlay).toContain('data-overlay-group-hover="group-1"')
  expect(overlay).toContain('stroke-width="0.0234375"')
  expect(overlay).not.toContain('data-overlay-key-id')
})
it('adds the anchor outline over the others without changing them, also when it is not the active Key', () => {
  const layout = createDefaultLayout({ name: 'Anchor outline' })
  layout.keys = ['dragged', 'active'].map((id, index) =>
    createDefaultKey({ id, position: { x: index, y: 0 }, primary: { width: 1, height: 1 } }))
  const draw = (anchorKeyId?: string) => renderToStaticMarkup(<EditorSelectionOverlay layout={layout} groups={[]}
    selection={{ selectedKeyIds: ['dragged', 'active'], activeKeyId: 'active' }} hover={undefined} pixelsPerU={64} anchorKeyId={anchorKeyId} />)
  const without = draw()
  const anchor = draw('dragged')
  expect(without).not.toContain('data-overlay-anchor-key-id')
  const outline = /<path data-overlay-anchor-key-id="dragged"[^>]*><\/path>/.exec(anchor)![0]
  expect(outline).toContain('stroke="var(--ij-color-selection)" stroke-width="0.046875"')
  expect(anchor.replace(outline, '')).toBe(without)
  // Last, so neither the next key's outline nor the selection box covers it.
  expect(anchor.endsWith(outline + '</g>')).toBe(true)
})
