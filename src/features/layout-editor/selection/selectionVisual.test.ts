import { describe, expect, it } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { computeGroupVisuals } from '../../../core/rendering/groupVisual'
import { DEFAULT_RENDER_TOKENS } from '../../../core/rendering/tokens'
import { computeEditorOverlayVisual, DEFAULT_EDITOR_OVERLAY_TOKENS } from './selectionVisual'

function fixture() {
  const layout = createDefaultLayout({ name: 'Overlay' })
  const first = createDefaultKey({ id: 'iso', position: { x: -3, y: -2 }, primary: { width: 1.25, height: 2 } })
  first.shape.secondary = { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }
  first.groupId = 'group-1'
  const second = createDefaultKey({ id: 'rotated', position: { x: 2, y: 1 }, primary: { width: 2, height: 1 } })
  layout.keys = [{ ...first, rotation: 15 }, { ...second, rotation: 90 }]
  layout.groups = [{ id: 'group-1', name: 'Group', color: '#6655AA' }]
  return layout
}
describe('pure Editor overlay visual', () => {
  it('uses the exact Formal Primary/Secondary silhouette with no decoration inset or radius', () => {
    const layout = fixture()
    const visual = computeEditorOverlayVisual(layout, [], { selectedKeyIds: ['iso'], activeKeyId: 'iso' }, undefined, 64)
    expect(visual.keyOutlines[0].silhouette.radius).toBe(0)
    expect(visual.keyOutlines[0].rotation).toBe(15)
    expect(visual.keyOutlines[0].silhouette.contours[0]).toEqual([
      { x: -.25, y: 0 }, { x: 1.25, y: 0 }, { x: 1.25, y: 2 },
      { x: 0, y: 2 }, { x: 0, y: 1 }, { x: -.25, y: 1 },
    ])
  })
  it('renders exactly one outline per Key with Active > Selected > Hover priority', () => {
    const layout = fixture()
    const active = computeEditorOverlayVisual(layout, [], { selectedKeyIds: ['iso'], activeKeyId: 'iso' },
      { type: 'key', keyId: 'iso' }, 64)
    expect(active.keyOutlines.map(item => item.mode)).toEqual(['active'])
    const selected = computeEditorOverlayVisual(layout, [], { selectedKeyIds: ['iso', 'rotated'], activeKeyId: 'rotated' },
      { type: 'key', keyId: 'iso' }, 64)
    expect(selected.keyOutlines.map(item => item.mode)).toEqual(['selected', 'active'])
    const hover = computeEditorOverlayVisual(layout, [], { selectedKeyIds: [] }, { type: 'key', keyId: 'iso' }, 64)
    expect(hover.keyOutlines.map(item => item.mode)).toEqual(['hover'])
  })
  it('converts all px strokes and dash lengths to World units', () => {
    const layout = fixture()
    const visual = computeEditorOverlayVisual(layout, [], { selectedKeyIds: ['iso', 'rotated'], activeKeyId: 'rotated' }, undefined, 32)
    expect(visual.keyOutlines.find(item => item.mode === 'selected')?.strokeWidth).toBe(2 / 32)
    expect(visual.keyOutlines.find(item => item.mode === 'active')?.strokeWidth).toBe(3 / 32)
    expect(visual.selectionBounds?.strokeWidth).toBe(1 / 32)
    expect(visual.selectionBounds?.dash).toEqual([5 / 32, 4 / 32])
  })
  it('shows World AABB bounds only for 2+ Keys, including rotation and negative coordinates', () => {
    const layout = fixture()
    const one = computeEditorOverlayVisual(layout, [], { selectedKeyIds: ['iso'], activeKeyId: 'iso' }, undefined, 64)
    expect(one.selectionBounds).toBeUndefined()
    const multi = computeEditorOverlayVisual(layout, [], { selectedKeyIds: ['iso', 'rotated'], activeKeyId: 'iso' }, undefined, 64)
    expect(multi.selectionBounds).toMatchObject({
      x: expect.any(Number), y: expect.any(Number), width: expect.any(Number), height: expect.any(Number),
    })
    expect(multi.selectionBounds!.x).toBeLessThan(-3)
    expect(multi.selectionBounds!.y).toBeLessThanOrEqual(-2)
    expect(multi.selectionBounds!.width).toBeGreaterThan(5.5)
  })
  it('uses effective GroupVisual bounds only for Group hover', () => {
    const layout = fixture()
    const groups = computeGroupVisuals(layout, DEFAULT_RENDER_TOKENS)
    expect(computeEditorOverlayVisual(layout, groups, { selectedKeyIds: [] }, { type: 'group', groupId: 'group-1' }, 64).groupHover?.group)
      .toBe(groups[0])
    expect(computeEditorOverlayVisual(layout, [], { selectedKeyIds: [] }, { type: 'group', groupId: 'group-1' }, 64).groupHover)
      .toBeUndefined()
  })
  it('keeps Editor tokens independent from Phase 8A render tokens', () => {
    expect(DEFAULT_EDITOR_OVERLAY_TOKENS).toEqual({
      hover: { color: 'var(--ij-color-text-subtle)', widthPx: 1.5, opacity: .85 },
      selection: { color: 'var(--ij-color-accent)', widthPx: 2, opacity: 1 },
      active: { color: 'var(--ij-color-accent)', widthPx: 3, opacity: 1 },
      anchor: { color: 'var(--ij-color-selection)', widthPx: 3, opacity: 1 },
      bounds: { color: 'var(--ij-color-accent)', widthPx: 1, dashPx: [5, 4], opacity: 1 },
    })
    expect(DEFAULT_EDITOR_OVERLAY_TOKENS).not.toBe(DEFAULT_RENDER_TOKENS)
  })
})
