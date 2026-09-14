import { describe, expect, it } from 'vitest'
import { beginGesture, updateGesture } from '../../../core/editor/gesture'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { computeEditorOverlayVisual } from '../selection/selectionVisual'
import { projectMovePreview } from './previewProjection'

function fixture() {
  const layout = createDefaultLayout({ name: 'Preview projection' })
  const a = createDefaultKey({ id: 'a', position: { x: -1, y: -1 }, primary: { width: 1, height: 1 } })
  let b = createDefaultKey({ id: 'b', position: { x: 1, y: 0 }, primary: { width: 1.25, height: 2 },
    secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 } })
  b = { ...b, rotation: 15 }
  a.groupId = b.groupId = 'g'
  layout.keys = [a, b]
  layout.groups = [{ id: 'g', name: 'Moving group', color: '#6655AA' }]
  layout.editor.snapMode = 'free'
  return layout
}

describe('Editor-only Move preview projection', () => {
  it('moves artwork, selection/active outline, bounds, Group AABB/name/theme from one effective geometry', () => {
    const formal = fixture()
    const before = structuredClone(formal)
    const runtime = updateGesture(beginGesture(formal.keys, ['a', 'b'], 1, { x: 0, y: 0 }, {
      kind: 'move', anchorKeyId: 'b', snapMode: 'free', gridSpacing: formal.editor.gridSpacing,
    }), { x: 2, y: -3 })
    const effective = projectMovePreview(formal, runtime.displayPreview)
    const visualBefore = computeLayoutVisual(formal)
    const visual = computeLayoutVisual(effective)
    const overlay = computeEditorOverlayVisual(effective, visual.groups,
      { selectedKeyIds: ['a', 'b'], activeKeyId: 'b' }, undefined, 64)
    expect(formal).toEqual(before)
    expect(effective.keys.map(key => key.position)).toEqual([{ x: 1, y: -4 }, { x: 3, y: -3 }])
    expect(visual.keys.map(key => key.position)).toEqual(effective.keys.map(key => key.position))
    expect(visual.groups[0].bounds.x - visualBefore.groups[0].bounds.x).toBeCloseTo(2, 12)
    expect(visual.groups[0].bounds.y - visualBefore.groups[0].bounds.y).toBeCloseTo(-3, 12)
    expect(visual.groups[0].label!.x - visualBefore.groups[0].label!.x).toBeCloseTo(2, 12)
    expect(visual.groups[0].label!.y - visualBefore.groups[0].label!.y).toBeCloseTo(-3, 12)
    expect(overlay.keyOutlines.map(outline => [outline.keyId, outline.mode, outline.position]))
      .toEqual([['a', 'selected', { x: 1, y: -4 }], ['b', 'active', { x: 3, y: -3 }]])
    expect(overlay.selectionBounds).toMatchObject({ x: 1, y: -4 })
  })

  it('recomputes a partially moved Group from previewed and stationary member geometry', () => {
    const formal = fixture()
    const before = computeLayoutVisual(formal).groups[0]
    const runtime = updateGesture(beginGesture(formal.keys, ['b'], 1, { x: 0, y: 0 }, {
      kind: 'move', anchorKeyId: 'b', snapMode: 'free', gridSpacing: formal.editor.gridSpacing,
    }), { x: 4, y: 0 })
    const projected = projectMovePreview(formal, runtime.displayPreview)
    const after = computeLayoutVisual(projected).groups[0]
    expect(after.bounds.width).toBeGreaterThan(before.bounds.width)
    expect(after.label?.x).toBe(before.label?.x)
    expect(formal.keys[1].position).toEqual({ x: 1, y: 0 })
  })

  it('returns the Formal Layout by identity when no preview exists', () => {
    const formal = fixture()
    expect(projectMovePreview(formal, undefined)).toBe(formal)
  })
})
