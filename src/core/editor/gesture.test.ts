import { describe, expect, it } from 'vitest'
import { GEOMETRY_EPSILON } from '../geometry/angle'
import { keyAnchorWorld } from '../geometry/rotation'
import { computeSelectionBounds } from '../geometry/selection'
import type { KeyGeometrySnapshot } from '../geometry/selection'
import { beginGesture, cancelGesture, commitGesture, evaluateGesture, updateGesture } from './gesture'
import type { GestureOptions } from './gesture'
import { geometryAlmostEqual } from './history'
import { selectKeys } from './selectionState'

function model(): KeyGeometrySnapshot[] {
  return [
    { id: 'a', position: { x: 0, y: 0 }, rotation: 0, shape: { primary: { width: 2, height: 1 }, stepped: false } },
    { id: 'b', position: { x: 4, y: -2 }, rotation: 15, shape: { primary: { width: 1.25, height: 2 }, secondary: { offsetX: -0.25, offsetY: 0, width: 1.5, height: 1 }, stepped: true } },
    { id: 'c', position: { x: -5, y: -3 }, rotation: 90, shape: { primary: { width: 1, height: 1 }, stepped: false } },
  ]
}
const options: GestureOptions[] = [
  { kind: 'move', anchorKeyId: 'b', snapMode: 'free', gridSpacing: { x: 0.125, y: 0.125 } },
  { kind: 'rotate-individual', anchor: 'top-left', referenceKeyId: 'b' },
  { kind: 'rotate-selection', anchor: 'top-center' },
  { kind: 'resize', handle: 'bottom-right' },
]
const start = { x: 2, y: 1 }
const end = { x: 3, y: 2 }
function targets(option: GestureOptions) { return option.kind === 'resize' ? ['a'] : ['b', 'a', 'b'] }
function begin(option: GestureOptions) { return beginGesture(model(), targets(option), 7, start, option) }
function freeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(freeze)
    Object.freeze(value)
  }
  return value
}

describe.each(options)('$kind session and transaction', option => {
  it('captures start IDs, geometry, options, pointer and fixed bounds/pivot', () => {
    const keys = model()
    const selection = selectKeys(keys, targets(option))
    const ids = [...selection.selectedKeyIds]
    const pointer = { ...start }
    const settings = { ...option }
    const runtime = beginGesture(keys, ids, 7, pointer, settings)
    const session = runtime.session
    expect(session.pointerId).toBe(7)
    expect(session.pointerStart).toEqual(start)
    expect(session.targetKeyIds).toEqual(option.kind === 'resize' ? ['a'] : ['a', 'b'])
    expect(session).toMatchObject(option)
    expect(session.startSnapshots).toEqual(keys.filter(key => ids.includes(key.id)))
    if (session.kind === 'rotate-selection') {
      expect(session.startBounds).toEqual(computeSelectionBounds(session.startSnapshots))
      expect(session.pivot.y).toBe(session.startBounds.minY)
      expect(session.pivot.x).toBeCloseTo((session.startBounds.minX + session.startBounds.maxX) / 2, 12)
    }
    const expected = evaluateGesture(session, end)
    // External selection/model/options changes cannot alter captured session information.
    ids.splice(0, ids.length, 'c')
    pointer.x = 999
    keys[0].position.x = 800
    keys[0].shape.primary.width = 600
    keys[1].shape.secondary!.offsetX = 42
    Object.assign(settings, { anchor: 'bottom-right', anchorKeyId: 'c', referenceKeyId: 'c', handle: 'left', gridSpacing: { x: 2, y: 2 } })
    selectKeys(keys, ['c'])
    expect(evaluateGesture(session, end)).toEqual(expected)
    expect(Object.isFrozen(session)).toBe(true)
    expect(Object.isFrozen(session.startSnapshots[0].shape.primary)).toBe(true)
  })
  it('evaluates path-independent candidates and does not write committed geometry', () => {
    const keys = model()
    const before = structuredClone(keys)
    const initial = beginGesture(keys, targets(option), 7, start, option)
    let runtime = updateGesture(initial, { x: 6, y: 4 })
    runtime = updateGesture(runtime, { x: -1, y: -3 })
    runtime = updateGesture(runtime, end)
    expect(runtime).toEqual(updateGesture(initial, end))
    expect(evaluateGesture(runtime.session, end)).toEqual(evaluateGesture(initial.session, end))
    expect(keys).toEqual(before)
  })
  it('re-evaluates pointerup rather than committing displayed pointermove geometry', () => {
    const runtime = updateGesture(begin(option), { x: 6, y: 4 })
    const candidate = evaluateGesture(runtime.session, end)
    const result = commitGesture(runtime, end)
    expect(result.status).toBe('committed')
    if (result.status !== 'committed' || !candidate.valid) throw new Error('Expected commit')
    expect(result.after).toEqual(candidate.geometry)
    expect(result.after).not.toEqual(runtime.displayPreview)
    expect(result.before).toEqual(runtime.session.startSnapshots)
    expect(result.patch).toEqual(result.after)
    expect(result.affectedKeyIds).toEqual(runtime.session.targetKeyIds)
    expect(result.historyEntry).toEqual({ targetKeyIds: result.affectedKeyIds, before: result.before, after: result.after })
  })
  it('cancels without patch/history and returns start geometry', () => {
    const runtime = updateGesture(begin(option), end)
    expect(cancelGesture(runtime)).toEqual({ status: 'cancelled', geometry: runtime.session.startSnapshots })
  })
  it('treats an unchanged pointerup as no-op even after a changed preview', () => {
    const runtime = updateGesture(begin(option), end)
    expect(commitGesture(runtime, start)).toEqual({ status: 'noop', geometry: runtime.session.startSnapshots })
  })
  it('does not mutate frozen runtime, session, snapshots or pointer inputs', () => {
    const keys = freeze(model())
    const settings = freeze({ ...option })
    const initial = freeze(beginGesture(keys, Object.freeze(targets(option)), 7, freeze({ ...start }), settings))
    const before = structuredClone(initial)
    const runtime = freeze(updateGesture(initial, freeze({ ...end })))
    evaluateGesture(runtime.session, start)
    commitGesture(runtime, start)
    cancelGesture(runtime)
    expect(initial).toEqual(before)
  })
})

describe('session validation', () => {
  it.each(options)('rejects empty and missing targets for $kind', option => {
    expect(() => beginGesture(model(), [], 1, start, option)).toThrow(RangeError)
    expect(() => beginGesture(model(), ['missing'], 1, start, option)).toThrow(RangeError)
  })
  it.each([NaN, Infinity, -Infinity])('rejects non-finite start %s for every gesture', value => {
    for (const option of options) {
      expect(() => beginGesture(model(), targets(option), 1, { x: value, y: 0 }, option)).toThrow(RangeError)
      expect(() => beginGesture(model(), targets(option), 1, { x: 0, y: value }, option)).toThrow(RangeError)
    }
  })
  it('rejects Anchor/Reference outside targets, multi-key resize, invalid grid and duplicate model IDs', () => {
    expect(() => beginGesture(model(), ['a'], 1, start, options[0])).toThrow(RangeError)
    expect(() => beginGesture(model(), ['a'], 1, start, options[1])).toThrow(RangeError)
    expect(() => beginGesture(model(), ['a', 'b'], 1, start, options[3])).toThrow(RangeError)
    expect(() => beginGesture(model(), ['a'], 1, start, { kind: 'move', anchorKeyId: 'a', snapMode: 'free', gridSpacing: { x: 0, y: 0 } })).toThrow(RangeError)
    expect(() => beginGesture([model()[0], model()[0]], ['a'], 1, start, options[3])).toThrow(RangeError)
  })
  it('rejects non-finite current pointers for Move/Rotation rather than making a last-preview fallback', () => {
    for (const option of options.slice(0, 3)) expect(() => updateGesture(begin(option), { x: NaN, y: 0 })).toThrow(RangeError)
  })
})

describe('invalid Resize display and commit', () => {
  it('keeps valid A only for display, recovers C from start, and cancels invalid pointerup', () => {
    const initial = begin(options[3])
    const a = updateGesture(initial, { x: 4, y: 3 })
    const b = updateGesture(a, { x: -1, y: 3 })
    expect(b.candidateValid).toBe(false)
    expect(b.displayPreview).toEqual(a.displayPreview)
    expect(evaluateGesture(b.session, { x: -1, y: 3 })).toEqual({ valid: false })
    const c = updateGesture(b, end)
    expect(c.candidateValid).toBe(true)
    expect(c).toEqual(updateGesture(initial, end))
    expect(commitGesture(a, { x: -1, y: 3 })).toEqual({ status: 'cancelled', geometry: initial.session.startSnapshots })
    expect(commitGesture(b, end)).toEqual(commitGesture(initial, end))
  })
  it('uses start geometry if the first candidate is invalid', () => {
    const runtime = beginGesture(model(), ['a'], 1, { x: -1, y: 0 }, options[3])
    expect(runtime.candidateValid).toBe(false)
    expect(runtime.displayPreview).toEqual(runtime.session.startSnapshots)
  })
})

it.each(options.slice(1, 3))('$kind resets to a valid zero-delta candidate at the pivot', option => {
  const initial = begin(option)
  const session = initial.session
  const pivot = session.kind === 'rotate-selection' ? session.pivot : keyAnchorWorld(session.startSnapshots[1], 'top-left')
  const changed = updateGesture(initial, end)
  const near = updateGesture(changed, pivot)
  expect(near.candidateValid).toBe(true)
  near.displayPreview.forEach((key, i) => expect(geometryAlmostEqual(key, session.startSnapshots[i])).toBe(true))
  expect(near.displayPreview).not.toEqual(changed.displayPreview)
  expect(commitGesture(changed, pivot).status).toBe('noop')
})

describe('no-op geometry comparison', () => {
  it('compares 0/360 and epsilon without modifying geometry or rounding candidate values', () => {
    const key = model()[0]
    const equivalent = { ...key, rotation: 360, position: { x: GEOMETRY_EPSILON / 2, y: 0 } }
    expect(geometryAlmostEqual(key, equivalent)).toBe(true)
    expect(equivalent.rotation).toBe(360)
    expect(equivalent.position.x).toBe(GEOMETRY_EPSILON / 2)
    const runtime = beginGesture([key], ['a'], 1, { x: 0, y: 0 }, { kind: 'move', anchorKeyId: 'a', snapMode: 'free', gridSpacing: { x: 0.125, y: 0.125 } })
    const candidate = evaluateGesture(runtime.session, { x: GEOMETRY_EPSILON / 2, y: 0 })
    if (!candidate.valid) throw new Error('Expected valid')
    expect(candidate.geometry[0].position.x).toBe(GEOMETRY_EPSILON / 2)
    expect(commitGesture(runtime, { x: GEOMETRY_EPSILON / 2, y: 0 }).status).toBe('noop')
    expect(commitGesture(runtime, { x: GEOMETRY_EPSILON * 2, y: 0 }).status).toBe('committed')
    const rotated = beginGesture([{ ...key, rotation: 360 }], ['a'], 1, start, { kind: 'rotate-individual', referenceKeyId: 'a', anchor: 'top-left' })
    expect(commitGesture(rotated, start).status).toBe('noop')
  })
  it.each(['width', 'height'] as const)('checks Primary %s with epsilon', field => {
    const key = model()[0]
    for (const [delta, expected] of [[GEOMETRY_EPSILON / 2, true], [0.01, false]] as const) {
      expect(geometryAlmostEqual(key, { ...key, shape: { ...key.shape, primary: { ...key.shape.primary, [field]: key.shape.primary[field] + delta } } })).toBe(expected)
    }
  })
  it.each(['offsetX', 'offsetY', 'width', 'height'] as const)('checks Secondary %s with epsilon', field => {
    const key = model()[1]
    for (const [delta, expected] of [[GEOMETRY_EPSILON / 2, true], [0.01, false]] as const) {
      expect(geometryAlmostEqual(key, { ...key, shape: { ...key.shape, secondary: { ...key.shape.secondary!, [field]: key.shape.secondary![field] + delta } } })).toBe(expected)
    }
  })
  it('checks Secondary presence, stepped, position, rotation and identity', () => {
    const key = model()[1]
    const absent = { ...key, shape: { primary: key.shape.primary, stepped: true } }
    expect(geometryAlmostEqual(key, absent)).toBe(false)
    expect(geometryAlmostEqual(absent, key)).toBe(false)
    expect(geometryAlmostEqual(key, { ...key, shape: { ...key.shape, stepped: false } })).toBe(false)
    expect(geometryAlmostEqual(key, { ...key, position: { ...key.position, y: 20 } })).toBe(false)
    expect(geometryAlmostEqual(key, { ...key, rotation: 20 })).toBe(false)
    expect(geometryAlmostEqual(key, { ...key, id: 'other' })).toBe(false)
  })
})
