import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import type { KeyGeometrySnapshot } from '../geometry/selection'
import { beginGesture, cancelGesture, commitGesture, updateGesture } from './gesture'
import type { GestureCommitResult, GestureOptions } from './gesture'
import { applyGeometryPatch, createHistory, pushHistory, redo, snapshotGeometry, undo } from './history'

function model(): KeyGeometrySnapshot[] {
  return [
    { id: 'untouched', position: { x: -2, y: -3 }, rotation: 0, shape: { primary: { width: 1, height: 1 }, stepped: false } },
    { id: 'b', position: { x: 4, y: 2 }, rotation: 15, shape: { primary: { width: 1.25, height: 2 }, secondary: { offsetX: -0.25, offsetY: 0, width: 1.5, height: 1 }, stepped: true } },
    { id: 'a', position: { x: 0, y: 0 }, rotation: 0, shape: { primary: { width: 2, height: 1 }, stepped: false } },
  ]
}
const move: GestureOptions = { kind: 'move', anchorKeyId: 'a', snapMode: 'free', gridSpacing: { x: 0.125, y: 0.125 } }
function committed(result: GestureCommitResult) {
  if (result.status !== 'committed') throw new Error('Expected commit')
  return result
}
function moveCommit(keys: readonly KeyGeometrySnapshot[], x: number) {
  return committed(commitGesture(beginGesture(keys, ['a', 'b'], 1, { x: 0, y: 0 }, move), { x, y: 0 }))
}
function freeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(freeze)
    Object.freeze(value)
  }
  return value
}

describe('geometry-only history (§13)', () => {
  it.each([
    move,
    { kind: 'rotate-individual', anchor: 'top-left', referenceKeyId: 'a' },
    { kind: 'rotate-selection', anchor: 'center' },
    { kind: 'resize', handle: 'bottom-right' },
  ] satisfies GestureOptions[])('$kind creates one entry and restores all targets by ID without changing model order', option => {
    const keys = model()
    const targets = option.kind === 'resize' ? ['a'] : ['a', 'b']
    const runtime = beginGesture(keys, targets, 1, { x: 2, y: 1 }, option)
    const result = committed(commitGesture(updateGesture(runtime, { x: 8, y: 5 }), { x: 3, y: 2 }))
    const history = pushHistory(createHistory(), result)
    expect(history.past).toHaveLength(1)
    expect(history.past[0].before).toHaveLength(targets.length)
    const applied = applyGeometryPatch(keys, result.patch)
    expect(applied[0]).toBe(keys[0])
    expect(applied.map(key => key.id)).toEqual(keys.map(key => key.id))
    const restored = undo(history, applied)
    expect(restored.geometry).toEqual(keys)
    expect(restored.geometry[0]).toBe(keys[0])
    expect(restored.history.past).toHaveLength(0)
    expect(restored.history.future).toHaveLength(1)
    const replayed = redo(restored.history, restored.geometry)
    expect(replayed.geometry).toEqual(applied)
    expect(replayed.geometry[0]).toBe(keys[0])
    expect(replayed.history.past).toHaveLength(1)
    expect(replayed.history.future).toHaveLength(0)
  })
  it('clears B redo after A, B, undo B, new C', () => {
    const keys = model()
    const a = moveCommit(keys, 1)
    const afterA = applyGeometryPatch(keys, a.patch)
    const historyA = pushHistory(createHistory(), a)
    const b = moveCommit(afterA, 2)
    const afterB = applyGeometryPatch(afterA, b.patch)
    const historyB = pushHistory(historyA, b)
    const undoneB = undo(historyB, afterB)
    expect(undoneB.geometry).toEqual(afterA)
    const c = moveCommit(undoneB.geometry, -4)
    const afterC = applyGeometryPatch(undoneB.geometry, c.patch)
    const historyC = pushHistory(undoneB.history, c)
    expect(historyC.past).toHaveLength(2)
    expect(historyC.future).toEqual([])
    expect(redo(historyC, afterC).geometry).toBe(afterC)
    expect(historyB.past).toHaveLength(2)
    expect(undoneB.history.future).toHaveLength(1)
  })
  it('does not add entries or clear redo for no-op, cancel or invalid Resize', () => {
    const keys = model()
    const a = moveCommit(keys, 1)
    const undone = undo(pushHistory(createHistory(), a), applyGeometryPatch(keys, a.patch))
    const initial = beginGesture(keys, ['a', 'b'], 1, { x: 0, y: 0 }, move)
    const resize = beginGesture(keys, ['a'], 1, { x: 2, y: 1 }, { kind: 'resize', handle: 'right' })
    const results = [commitGesture(initial, { x: 0, y: 0 }), cancelGesture(initial), commitGesture(updateGesture(resize, { x: 4, y: 1 }), { x: -1, y: 1 })]
    expect(results.map(result => result.status)).toEqual(['noop', 'cancelled', 'cancelled'])
    for (const result of results) {
      expect(pushHistory(undone.history, result)).toBe(undone.history)
      expect(pushHistory(createHistory(), result).past).toEqual([])
      expect(result).not.toHaveProperty('patch')
      expect(result).not.toHaveProperty('historyEntry')
    }
  })
  it('undoes and redoes multiple entries in stack order', () => {
    const keys = model()
    const a = moveCommit(keys, 1)
    const afterA = applyGeometryPatch(keys, a.patch)
    const b = moveCommit(afterA, 2)
    const afterB = applyGeometryPatch(afterA, b.patch)
    const history = pushHistory(pushHistory(createHistory(), a), b)
    const u1 = undo(history, afterB)
    const u2 = undo(u1.history, u1.geometry)
    expect(u2.geometry).toEqual(keys)
    const r1 = redo(u2.history, u2.geometry)
    expect(r1.geometry).toEqual(afterA)
    expect(redo(r1.history, r1.geometry).geometry).toEqual(afterB)
  })
  it('rejects missing targets atomically in both undo and redo', () => {
    const keys = model()
    const result = moveCommit(keys, 1)
    const history = pushHistory(createHistory(), result)
    const after = applyGeometryPatch(keys, result.patch)
    const incomplete = freeze(after.filter(key => key.id !== 'a'))
    const saved = structuredClone(incomplete)
    expect(() => undo(history, incomplete)).toThrow(RangeError)
    expect(incomplete).toEqual(saved)
    expect(history.past).toHaveLength(1)
    const undone = undo(history, after)
    expect(() => redo(undone.history, undone.geometry.filter(key => key.id !== 'b'))).toThrow(RangeError)
    expect(undone.history.future).toHaveLength(1)
  })
  it('applies by ID regardless of patch order and preserves caller non-geometry data', () => {
    const keys = model().map(key => ({ ...key, label: key.id }))
    const result = moveCommit(keys, 1)
    const after = applyGeometryPatch(keys, [...result.patch].reverse())
    expect(after.map(key => key.id)).toEqual(keys.map(key => key.id))
    expect(after).toMatchObject(keys.map(key => ({ id: key.id, label: key.label })))
    expect(() => applyGeometryPatch(keys, [result.patch[0], result.patch[0]])).toThrow(RangeError)
  })
  it('has no changes when undo/redo stacks are empty', () => {
    const history = createHistory()
    const keys = model()
    expect(undo(history, keys)).toEqual({ history, geometry: keys })
    expect(redo(history, keys)).toEqual({ history, geometry: keys })
  })
  it('does not mutate frozen entry/history/model and detaches snapshot ownership', () => {
    const keys = model()
    const copied = snapshotGeometry(keys)
    keys[1].shape.secondary!.width = 77
    keys[1].position.x = 99
    expect(copied[1].shape.secondary!.width).toBe(1.5)
    expect(copied[1].position.x).toBe(4)
    const result = freeze(moveCommit(copied, 1))
    const entryBefore = structuredClone(result.historyEntry)
    const initial = freeze(createHistory())
    const history = freeze(pushHistory(initial, result))
    const historyBefore = structuredClone(history)
    const after = freeze(applyGeometryPatch(copied, result.patch))
    const undone = undo(history, after)
    redo(freeze(undone.history), freeze(undone.geometry))
    expect(history).toEqual(historyBefore)
    expect(result.historyEntry).toEqual(entryBefore)
    expect(initial).toEqual({ past: [], future: [] })
    expect(Object.isFrozen(history.past[0].after[0].position)).toBe(true)
  })
  it('undo/redo exactly restores committed snapshots for bounded translations (fast-check)', () => {
    fc.assert(fc.property(fc.integer({ min: -1000, max: 1000 }).filter(x => x !== 0), x => {
      const keys = model()
      const result = moveCommit(keys, x)
      const after = applyGeometryPatch(keys, result.patch)
      const restored = undo(pushHistory(createHistory(), result), after)
      expect(restored.geometry).toEqual(keys)
      expect(redo(restored.history, restored.geometry).geometry).toEqual(after)
    }), { seed: 20260909, numRuns: 300 })
  })
})
