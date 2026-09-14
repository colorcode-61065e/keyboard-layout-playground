import { describe, expect, it } from 'vitest'
import { createHistory } from '../../../core/editor/history'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { applyGeometryCommit, redoGeometry, undoGeometry } from '../move/document'
import { createNumericResizeCommit } from './numericResize'

function fixture() {
  const layout = createDefaultLayout({ name: 'Numeric resize' })
  layout.keys = [{ ...createDefaultKey({ id: 'iso', position: { x: -2, y: 3 }, primary: { width: 1.25, height: 2 },
    secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 } }), rotation: 15,
    kleRoundTrip: { originalPosition: { x: -2, y: 3 }, originalRotation: { x: 0, y: 0, angle: 15 } } }]
  layout.kleRoundTrip = { originalRows: [['ISO']] }
  return layout
}

describe('Numeric Primary Resize', () => {
  it.each([
    [{ width: 2 }, { width: 2, height: 2 }],
    [{ height: 3 }, { width: 1.25, height: 3 }],
    [{ width: 2.5, height: .75 }, { width: 2.5, height: .75 }],
  ] as const)('applies %o while preserving origin, rotation, Secondary and KLE source', (values, primary) => {
    const layout = fixture()
    const next = applyGeometryCommit(layout, createHistory(), createNumericResizeCommit(layout, 'iso', values))
    expect(next.layout.keys[0].shape.primary).toEqual(primary)
    expect(next.layout.keys[0].position).toEqual({ x: -2, y: 3 })
    expect(next.layout.keys[0].rotation).toBe(15)
    expect(next.layout.keys[0].shape.secondary).toEqual({ offsetX: -.25, offsetY: 0, width: 1.5, height: 1 })
    expect(next.layout.keys[0].kleRoundTrip).toBe(layout.keys[0].kleRoundTrip)
    expect(next.layout.kleRoundTrip).toBe(layout.kleRoundTrip)
    expect(next.history.past).toHaveLength(1)
  })

  it.each([0, -1, NaN, Infinity, -Infinity])('rejects invalid width %s without document/history change', width => {
    const layout = fixture()
    const history = createHistory()
    const result = applyGeometryCommit(layout, history, createNumericResizeCommit(layout, 'iso', { width }))
    expect(result.layout).toBe(layout)
    expect(result.history).toBe(history)
  })

  it('makes W/H one history entry and Undo/Redo restores both while leaving non-geometry data intact', () => {
    const layout = fixture()
    const applied = applyGeometryCommit(layout, createHistory(),
      createNumericResizeCommit(layout, 'iso', { width: 3, height: 4 }))
    expect(applied.history.past).toHaveLength(1)
    const undone = undoGeometry(applied.layout, applied.history)
    expect(undone.layout.keys[0].shape.primary).toEqual({ width: 1.25, height: 2 })
    const redone = redoGeometry(undone.layout, undone.history)
    expect(redone.layout.keys[0].shape.primary).toEqual({ width: 3, height: 4 })
    expect(redone.layout.keys[0].shape.secondary).toEqual(layout.keys[0].shape.secondary)
    expect(redone.layout.keys[0].kleRoundTrip).toBe(layout.keys[0].kleRoundTrip)
  })

  it('returns no-op for unchanged dimensions and rejects missing IDs', () => {
    const layout = fixture()
    expect(createNumericResizeCommit(layout, 'iso', { width: 1.25, height: 2 }).status).toBe('noop')
    expect(() => createNumericResizeCommit(layout, 'missing', { width: 2 })).toThrow(RangeError)
  })
})
