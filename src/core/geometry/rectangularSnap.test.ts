import { expect, it } from 'vitest'
import fc from 'fast-check'
import { mmToU } from '../units/measurement'
import { snapPoint, snapTranslation, snapScalar } from './snap'
import { createDefaultKey } from '../model/defaults'
import { previewMove } from '../editor/preview'
import { beginGesture, updateGesture, commitGesture } from '../editor/gesture'
import { applyGeometryPatch, createHistory, pushHistory, undo, redo } from '../editor/history'

const spacings = [{ x: .25, y: .25 }, { x: .25, y: .125 }, { x: mmToU(18), y: mmToU(17) }]
it.each(spacings)('snaps each axis independently on $x by $y u grids', spacing => {
  for (const sign of [1, -1]) {
    const point = { x: sign * 1.5 * spacing.x, y: sign * 2.5 * spacing.y }
    const after = snapPoint(point, spacing)
    expect(after.x).toBeCloseTo(sign * 2 * spacing.x, 12)
    expect(after.y).toBeCloseTo(sign * 3 * spacing.y, 12)
    expect(snapPoint(after, spacing)).toEqual(after)
    expect(after).toEqual({ x: snapScalar(point.x, spacing.x), y: snapScalar(point.y, spacing.y) })
  }
})
it.each(['grid', 'relative-grid', 'free'] as const)('18 by 17mm %s keeps one Anchor translation for all keys', snapMode => {
  const spacing = Object.freeze(spacings[2])
  const keys = [createDefaultKey({ id: 'a', position: { x: 3.02, y: -.04 }, primary: { width: .85, height: 1 } }),
    createDefaultKey({ id: 'b', position: { x: .03, y: -.07 }, primary: { width: .9, height: 1 } })]
  const start = { x: 4, y: -5 }, end = { x: 5.6, y: -6.4 }
  const delta = { x: end.x - start.x, y: end.y - start.y }
  const moved = previewMove(keys, start, end, { gridSpacing: spacing, snapMode, anchorKeyId: 'b' }).geometry
  const expected = snapMode === 'free' ? delta : snapMode === 'relative-grid' ? snapPoint(delta, spacing)
    : { x: snapScalar(keys[1].position.x + delta.x, spacing.x) - keys[1].position.x,
      y: snapScalar(keys[1].position.y + delta.y, spacing.y) - keys[1].position.y }
  moved.forEach((key, i) => {
    expect(key.position.x - keys[i].position.x).toBeCloseTo(expected.x, 12)
    expect(key.position.y - keys[i].position.y).toBeCloseTo(expected.y, 12)
  })
  expect(moved[0].position.x - moved[1].position.x).toBeCloseTo(keys[0].position.x - keys[1].position.x, 12)
  expect(moved[0].position.y - moved[1].position.y).toBeCloseTo(keys[0].position.y - keys[1].position.y, 12)
  expect(snapTranslation(keys[1].position, delta, snapMode, spacing)).toEqual(expected)
})
it('owns gesture spacing and keeps snapshot/Undo/Redo semantics', () => {
  const key = createDefaultKey({ id: 'a', position: { x: .03, y: -.07 }, primary: { width: 1, height: 1 } })
  const gridSpacing = { ...spacings[2] }
  const runtime = beginGesture([key], ['a'], 1, { x: 0, y: 0 }, { kind: 'move', anchorKeyId: 'a', snapMode: 'grid', gridSpacing })
  gridSpacing.x = 10
  const end = { x: 1, y: -1 }
  const direct = commitGesture(runtime, end)
  const indirect = commitGesture(updateGesture(runtime, { x: 99, y: 99 }), end)
  expect(indirect).toEqual(direct)
  expect(runtime.session.kind === 'move' && runtime.session.gridSpacing).toEqual(spacings[2])
  expect(direct.status).toBe('committed')
  if (direct.status !== 'committed') throw new Error('Expected move commit')
  const moved = applyGeometryPatch([key], direct.patch)
  const history = pushHistory(createHistory(), direct)
  const reversed = undo(history, moved)
  expect(reversed.geometry).toEqual([key])
  expect(redo(reversed.history, reversed.geometry).geometry).toEqual(moved)
})
it('property: rectangular snap is on each axis grid and shared movement preserves offsets', () => {
  const finite = (min: number, max: number) => fc.double({ min, max, noNaN: true, noDefaultInfinity: true })
  const point = fc.record({ x: finite(-100, 100), y: finite(-100, 100) })
  const spacing = fc.record({ x: finite(.05, 2), y: finite(.05, 2) })
  fc.assert(fc.property(point, point, point, spacing, (a, b, delta, gridSpacing) => {
    const snapped = snapPoint(a, gridSpacing)
    for (const axis of ['x', 'y'] as const) expect(snapped[axis] / gridSpacing[axis]).toBeCloseTo(Math.round(snapped[axis] / gridSpacing[axis]), 10)
    const keys = [a, b].map((position, i) => createDefaultKey({ id: String(i), position, primary: { width: 1, height: 1 } }))
    for (const snapMode of ['grid', 'relative-grid', 'free'] as const) {
      const moved = previewMove(keys, { x: 0, y: 0 }, delta, { gridSpacing, snapMode, anchorKeyId: '1' }).geometry
      expect(moved[0].position.x - moved[1].position.x).toBeCloseTo(a.x - b.x, 10)
      expect(moved[0].position.y - moved[1].position.y).toBeCloseTo(a.y - b.y, 10)
    }
  }), { seed: 20260910, numRuns: 500 })
})
