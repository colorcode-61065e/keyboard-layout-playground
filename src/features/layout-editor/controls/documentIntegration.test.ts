import { describe, expect, it } from 'vitest'
import { beginGesture, commitGesture } from '../../../core/editor/gesture'
import { createHistory } from '../../../core/editor/history'
import { keyAnchorWorld } from '../../../core/geometry/rotation'
import { boundsAnchors } from '../../../core/geometry/rect'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import { localToWorld } from '../../../core/geometry/transform'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { applyGeometryCommit, redoGeometry, undoGeometry } from '../move/document'

function fixture() {
  const layout = createDefaultLayout({ name: 'Transform document' })
  layout.keys = Array.from({ length: 3 }, (_, index) => ({
    ...createDefaultKey({ id: String(index), position: { x: index, y: 0 }, primary: { width: 1, height: 1 } }),
    kleRoundTrip: { originalPosition: { x: index, y: 0 }, originalRotation: { x: 0, y: 0, angle: 0 } },
  }))
  layout.kleRoundTrip = { originalRows: [['A', 'B', 'C']] }
  layout.tomlRunHints = [{ keyIds: ['0', '1', '2'], direction: 'row', sourceOrder: 0 }]
  return layout
}

describe('Rotation / Resize document transactions', () => {
  it('commits a rigid Group-style rotation as one entry, preserves a valid Run Hint/KLE source, and Undo/Redo atomically', () => {
    const layout = fixture()
    const bounds = computeSelectionBounds(layout.keys)!
    const pivot = boundsAnchors(bounds).center
    const start = { x: pivot.x, y: pivot.y - 2 }
    const runtime = beginGesture(layout.keys, ['0', '1', '2'], 1, start,
      { kind: 'rotate-selection', anchor: 'center' })
    const applied = applyGeometryCommit(layout, createHistory(),
      commitGesture(runtime, { x: pivot.x + 2, y: pivot.y }))
    expect(applied.history.past).toHaveLength(1)
    expect(applied.layout.keys.map(key => key.rotation)).toEqual([90, 90, 90])
    expect(applied.layout.tomlRunHints).toEqual(layout.tomlRunHints)
    expect(applied.layout.kleRoundTrip).toBe(layout.kleRoundTrip)
    applied.layout.keys.forEach((key, index) => expect(key.kleRoundTrip).toBe(layout.keys[index].kleRoundTrip))
    const undone = undoGeometry(applied.layout, applied.history)
    expect(undone.layout.keys.map(key => [key.position, key.rotation]))
      .toEqual(layout.keys.map(key => [key.position, key.rotation]))
    const redone = redoGeometry(undone.layout, undone.history)
    expect(redone.layout.keys.map(key => [key.position, key.rotation]))
      .toEqual(applied.layout.keys.map(key => [key.position, key.rotation]))
  })

  it('commits one rotated ISO Primary resize entry without Secondary, rotation, or KLE metadata changes', () => {
    const layout = fixture()
    layout.keys[0] = { ...layout.keys[0], position: { x: -1, y: 2 }, rotation: 15,
      shape: { primary: { width: 1.25, height: 2 }, secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }, stepped: false } }
    const start = keyAnchorWorld(layout.keys[0], 'bottom-right')
    const current = localToWorld({ x: 2, y: 3 }, layout.keys[0].position, layout.keys[0].rotation)
    const result = applyGeometryCommit(layout, createHistory(), commitGesture(beginGesture(layout.keys, ['0'], 2, start,
      { kind: 'resize', handle: 'bottom-right' }), current))
    expect(result.history.past).toHaveLength(1)
    expect(result.layout.keys[0].shape.primary).toEqual({ width: 2, height: 3 })
    expect(result.layout.keys[0].shape.secondary).toEqual(layout.keys[0].shape.secondary)
    expect(result.layout.keys[0].rotation).toBe(15)
    expect(result.layout.keys[0].kleRoundTrip).toBe(layout.keys[0].kleRoundTrip)
    expect(result.issues.filter(issue => issue.severity === 'error')).toEqual([])
  })
})
