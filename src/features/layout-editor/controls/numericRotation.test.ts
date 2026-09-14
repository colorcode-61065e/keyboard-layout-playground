import { describe, expect, it } from 'vitest'
import { beginGesture, commitGesture } from '../../../core/editor/gesture'
import { createHistory, geometryAlmostEqual } from '../../../core/editor/history'
import { keyAnchorWorld, rotateKeyAroundAnchor, rotateSelectionAroundAnchor } from '../../../core/geometry/rotation'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { applyGeometryCommit, redoGeometry, undoGeometry } from '../move/document'
import { createNumericRotationCommit, parseNumericRotationInput } from './numericRotation'
import { createNumericResizeCommit } from './numericResize'

function fixture() {
  const layout = createDefaultLayout({ name: 'Numeric rotation' })
  layout.keys = [
    { ...createDefaultKey({ id: 'a', position: { x: -2, y: 1 }, primary: { width: 1, height: 1 } }), rotation: 30,
      kleRoundTrip: { originalPosition: { x: -2, y: 1 }, originalRotation: { x: 0, y: 0, angle: 30 } } },
    { ...createDefaultKey({ id: 'b', position: { x: .5, y: -.25 }, primary: { width: 1.5, height: .75 } }), rotation: 345,
      kleRoundTrip: { originalPosition: { x: .5, y: -.25 }, originalRotation: { x: 0, y: 0, angle: 345 } } },
    { ...createDefaultKey({ id: 'iso', position: { x: 3, y: .5 }, primary: { width: 1.25, height: 2 },
      secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 } }), rotation: 15,
      kleRoundTrip: { originalPosition: { x: 3, y: .5 }, originalRotation: { x: 0, y: 0, angle: 15 } } },
  ]
  layout.groups = [{ id: 'group', name: 'Numeric group', color: '#6655AA' }]
  layout.keys[0].groupId = layout.keys[1].groupId = 'group'
  layout.kleRoundTrip = { originalRows: [['A', 'B', 'ISO']] }
  layout.tomlRunHints = [{ keyIds: ['a', 'b', 'iso'], direction: 'row', sourceOrder: 0 }]
  return layout
}

function expectGeometryEqual(actual: typeof fixture extends () => infer T ? T extends { keys: infer K } ? K : never : never,
  expected: readonly { id: string; position: { x: number; y: number }; rotation: number; shape: object }[]) {
  ;(actual as ReturnType<typeof fixture>['keys']).forEach((key, index) => {
    expect(geometryAlmostEqual(key, expected[index] as ReturnType<typeof fixture>['keys'][number])).toBe(true)
  })
}

describe('Numeric Rotation validation', () => {
  it.each([
    ['-360', -360], ['360', 360], ['-180', -180], ['0', 0], ['22.5', 22.5], ['-7.25', -7.25], ['0.1', .1],
  ])('accepts %s', (input, expected) => expect(parseNumericRotationInput(input)).toBe(expected))

  it.each(['', ' ', 'nope', 'NaN', 'Infinity', '-Infinity', '-360.0001', '360.0001'])(
    'rejects %j', input => expect(parseNumericRotationInput(input)).toBeUndefined())
})

describe('Numeric Rotation transactions', () => {
  it.each([
    ['center', 90], ['top-left', 90], ['top-center', -45],
  ] as const)('rotates a Key around %s by the explicit delta', (anchor, delta) => {
    const layout = fixture()
    const expected = rotateKeyAroundAnchor(layout.keys[0], anchor, delta)
    const result = createNumericRotationCommit(layout, ['a'], 'rotate-individual', anchor, delta)
    expect(result.status).toBe('committed')
    if (result.status !== 'committed') return
    expect(geometryAlmostEqual(result.after[0], expected)).toBe(true)
    expect(result.after[0].shape).toEqual(layout.keys[0].shape)
    expect(layout.keys[0].rotation).toBe(30)
  })

  it('normalizes the Formal rotation after applying a relative delta', () => {
    const layout = fixture()
    const plus = createNumericRotationCommit(layout, ['a'], 'rotate-individual', 'center', 45)
    const minus = createNumericRotationCommit(layout, ['a'], 'rotate-individual', 'center', -60)
    expect(plus.status === 'committed' ? plus.after[0].rotation : undefined).toBe(75)
    expect(minus.status === 'committed' ? minus.after[0].rotation : undefined).toBe(330)
  })

  it('uses the ISO Enter Local Bounding Box anchor without changing either rectangle', () => {
    const layout = fixture()
    const expected = rotateKeyAroundAnchor(layout.keys[2], 'top-left', 22.5)
    const result = createNumericRotationCommit(layout, ['iso'], 'rotate-individual', 'top-left', 22.5)
    expect(result.status).toBe('committed')
    if (result.status !== 'committed') return
    expect(geometryAlmostEqual(result.after[0], expected)).toBe(true)
    expect(result.after[0].shape.primary).toEqual({ width: 1.25, height: 2 })
    expect(result.after[0].shape.secondary).toEqual({ offsetX: -.25, offsetY: 0, width: 1.5, height: 1 })
  })

  it('rotates mixed Keys individually around their own same-kind anchors', () => {
    const layout = fixture()
    const result = createNumericRotationCommit(layout, ['iso', 'a', 'b'], 'rotate-individual', 'top-left', 30)
    const expected = layout.keys.map(key => rotateKeyAroundAnchor(key, 'top-left', 30))
    expect(result.status).toBe('committed')
    if (result.status !== 'committed') return
    expect(result.affectedKeyIds).toEqual(['a', 'b', 'iso'])
    result.after.forEach((key, index) => expect(geometryAlmostEqual(key, expected[index])).toBe(true))
  })

  it('rigidly rotates a Selection or Group around its common World AABB anchor', () => {
    const layout = fixture()
    const target = layout.keys.slice(0, 2)
    const beforeDistance = Math.hypot(target[0].position.x - target[1].position.x,
      target[0].position.y - target[1].position.y)
    const expected = rotateSelectionAroundAnchor(target, 'bottom-right', -45)!
    const result = createNumericRotationCommit(layout, ['a', 'b'], 'rotate-selection', 'bottom-right', -45)
    expect(result.status).toBe('committed')
    if (result.status !== 'committed') return
    result.after.forEach((key, index) => expect(geometryAlmostEqual(key, expected[index])).toBe(true))
    expect(Math.hypot(result.after[0].position.x - result.after[1].position.x,
      result.after[0].position.y - result.after[1].position.y)).toBeCloseTo(beforeDistance, 12)
    expect(layout.groups).toEqual([{ id: 'group', name: 'Numeric group', color: '#6655AA' }])
  })

  it.each([0, 360, -360])('treats the valid semantic no-op %s as history-free', delta => {
    const layout = fixture()
    const history = createHistory()
    const result = createNumericRotationCommit(layout, ['a', 'b'], 'rotate-selection', 'top-left', delta)
    expect(result.status).toBe('noop')
    const applied = applyGeometryCommit(layout, history, result)
    expect(applied.layout).toBe(layout)
    expect(applied.history).toBe(history)
  })

  it.each([NaN, Infinity, -Infinity, -360.0001, 360.0001])('rejects invalid delta %s without history', delta => {
    const layout = fixture()
    const history = createHistory()
    const applied = applyGeometryCommit(layout, history,
      createNumericRotationCommit(layout, ['a'], 'rotate-individual', 'center', delta))
    expect(applied.layout).toBe(layout)
    expect(applied.history).toBe(history)
  })

  it('commits multi-Key rotation once and Undo/Redo preserves selection-independent model metadata', () => {
    const layout = fixture()
    const applied = applyGeometryCommit(layout, createHistory(),
      createNumericRotationCommit(layout, ['a', 'b'], 'rotate-selection', 'center', 90))
    expect(applied.history.past).toHaveLength(1)
    expect(applied.layout.kleRoundTrip).toBe(layout.kleRoundTrip)
    expect(applied.layout.keys[0].kleRoundTrip).toBe(layout.keys[0].kleRoundTrip)
    const undone = undoGeometry(applied.layout, applied.history)
    expectGeometryEqual(undone.layout.keys, layout.keys)
    const redone = redoGeometry(undone.layout, undone.history)
    expectGeometryEqual(redone.layout.keys, applied.layout.keys)
  })

  it('shares one History stack with Move and Resize across three Undo/Redo operations', () => {
    const layout = fixture()
    const moved = applyGeometryCommit(layout, createHistory(), commitGesture(beginGesture(layout.keys, ['a'], 1,
      { x: 0, y: 0 }, { kind: 'move', snapMode: 'free', anchorKeyId: 'a', gridSpacing: { x: .25, y: .25 } }),
    { x: 1, y: -.5 }))
    const rotated = applyGeometryCommit(moved.layout, moved.history,
      createNumericRotationCommit(moved.layout, ['a', 'b'], 'rotate-selection', 'center', 45))
    const resized = applyGeometryCommit(rotated.layout, rotated.history,
      createNumericResizeCommit(rotated.layout, 'iso', { width: 1.5, height: 2.25 }))
    expect(resized.history.past).toHaveLength(3)
    const undoResize = undoGeometry(resized.layout, resized.history)
    const undoRotate = undoGeometry(undoResize.layout, undoResize.history)
    const undoMove = undoGeometry(undoRotate.layout, undoRotate.history)
    expectGeometryEqual(undoMove.layout.keys, layout.keys)
    const redoMove = redoGeometry(undoMove.layout, undoMove.history)
    const redoRotate = redoGeometry(redoMove.layout, redoMove.history)
    const redoResize = redoGeometry(redoRotate.layout, redoRotate.history)
    expectGeometryEqual(redoResize.layout.keys, resized.layout.keys)
  })

  it.each(['center', 'top-left'] as const)('matches Pointer Rotation geometry for %s', anchor => {
    const layout = fixture()
    const key = layout.keys[0]
    const pivot = keyAnchorWorld(key, anchor)
    const pointerStart = { x: pivot.x + 1, y: pivot.y }
    const pointerCurrent = { x: pivot.x, y: pivot.y + 1 }
    const pointer = commitGesture(beginGesture(layout.keys, ['a'], 1, pointerStart,
      { kind: 'rotate-individual', anchor, referenceKeyId: 'a' }), pointerCurrent)
    const numeric = createNumericRotationCommit(layout, ['a'], 'rotate-individual', anchor, 90)
    expect(pointer.status).toBe('committed')
    expect(numeric.status).toBe('committed')
    if (pointer.status === 'committed' && numeric.status === 'committed') {
      expect(geometryAlmostEqual(pointer.after[0], numeric.after[0])).toBe(true)
    }
  })

  it('does not mutate the input Layout or Key objects', () => {
    const layout = fixture()
    const positions = layout.keys.map(key => ({ ...key.position }))
    const rotations = layout.keys.map(key => key.rotation)
    createNumericRotationCommit(layout, ['a', 'b', 'iso'], 'rotate-individual', 'center-right', 27.5)
    expect(layout.keys.map(key => key.position)).toEqual(positions)
    expect(layout.keys.map(key => key.rotation)).toEqual(rotations)
  })

  it('rejects empty, duplicate, and missing target sets', () => {
    const layout = fixture()
    expect(() => createNumericRotationCommit(layout, [], 'rotate-individual', 'center', 10)).toThrow(RangeError)
    expect(() => createNumericRotationCommit(layout, ['a', 'a'], 'rotate-individual', 'center', 10)).toThrow(RangeError)
    expect(() => createNumericRotationCommit(layout, ['missing'], 'rotate-individual', 'center', 10)).toThrow(RangeError)
  })
})
