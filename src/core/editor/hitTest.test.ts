import { describe, expect, it } from 'vitest'
import { createDefaultKey } from '../model/defaults'
import { localToWorld } from '../geometry/transform'
import { hitTestEditor, hitTestKey } from './hitTest'

function key(id = 'key-1') {
  return createDefaultKey({ id, position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
}

describe('Formal Key hit test', () => {
  it.each([
    ['inside', { x: .5, y: .5 }, true],
    ['outside', { x: 1.2, y: .5 }, false],
    ['boundary', { x: 1, y: 1 }, true],
    ['epsilon boundary', { x: 1 + 5e-10, y: .5 }, true],
  ] as const)('%s Primary', (_name, point, expected) => {
    expect(hitTestKey(key(), point)).toBe(expected)
  })
  it.each([
    ['Primary only', { x: .5, y: 1.5 }, true],
    ['Secondary only left-top extension', { x: -.125, y: .5 }, true],
    ['overlap', { x: .5, y: .5 }, true],
    ['bounding-box gap', { x: -.125, y: 1.5 }, false],
    ['outside union', { x: -.3, y: .5 }, false],
  ] as const)('%s for ISO compound union', (_name, point, expected) => {
    const iso = { ...key(), shape: { primary: { width: 1.25, height: 2 },
      secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }, stepped: false } }
    expect(hitTestKey(iso, point)).toBe(expected)
  })
  it('preserves ISO compound hit semantics after 15 degree rotation', () => {
    const iso = { ...key(), position: { x: -3, y: 2 }, rotation: 15, shape: {
      primary: { width: 1.25, height: 2 },
      secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 },
      stepped: false,
    } }
    for (const [local, expected] of [
      [{ x: .5, y: 1.5 }, true],
      [{ x: -.125, y: .5 }, true],
      [{ x: .5, y: .5 }, true],
      [{ x: -.125, y: 1.5 }, false],
    ] as const) {
      expect(hitTestKey(iso, localToWorld(local, iso.position, iso.rotation))).toBe(expected)
    }
  })
  it.each([15, 90])('uses inverse Local transform at %s degrees', rotation => {
    const rotated = { ...key(), position: { x: -3, y: 2 }, rotation }
    expect(hitTestKey(rotated, localToWorld({ x: .2, y: .8 }, rotated.position, rotation))).toBe(true)
    expect(hitTestKey(rotated, localToWorld({ x: 1.2, y: .8 }, rotated.position, rotation))).toBe(false)
  })
  it('rejects a rotated World AABB corner outside the Formal shape', () => {
    const rotated = { ...key(), rotation: 45 }
    expect(hitTestKey(rotated, { x: -Math.SQRT1_2, y: 0 })).toBe(false)
  })
  it('supports negative World coordinates', () => {
    const negative = { ...key(), position: { x: -8, y: -4 }, rotation: 15 }
    expect(hitTestKey(negative, localToWorld({ x: .5, y: .5 }, negative.position, negative.rotation))).toBe(true)
  })
  it.each(['JEWEL', 'stepped'] as const)('%s visual treatment does not change Formal hit geometry', variant => {
    let candidate = key()
    if (variant === 'JEWEL') candidate = { ...candidate,
      keycapStyle: { profile: 'JEWEL', baseColor: '#303034', stoneColor: '#8A63A8' } }
    else {
      candidate.shape.stepped = true
      candidate.shape.secondary = { offsetX: .5, offsetY: 1, width: 1, height: .5 }
    }
    expect(hitTestKey(candidate, { x: .5, y: .5 })).toBe(true)
    expect(hitTestKey(candidate, { x: 1.25, y: variant === 'stepped' ? 1.25 : .5 })).toBe(variant === 'stepped')
  })
})

describe('Editor target priority and ordering', () => {
  const groups = [
    { groupId: 'back', bounds: { x: -.5, y: -.5, width: 2, height: 2 } },
    { groupId: 'front', bounds: { x: -.25, y: -.25, width: 2, height: 2 } },
  ]
  it('selects the frontmost overlapping Key and follows model order changes', () => {
    const a = key('back-key'), b = key('front-key')
    expect(hitTestEditor([a, b], [], { x: .5, y: .5 })).toEqual({ type: 'key', keyId: 'front-key' })
    expect(hitTestEditor([b, a], [], { x: .5, y: .5 })).toEqual({ type: 'key', keyId: 'back-key' })
  })
  it('enforces Key > Group UI > Background', () => {
    expect(hitTestEditor([key()], groups, { x: .5, y: .5 })).toEqual({ type: 'key', keyId: 'key-1' })
    expect(hitTestEditor([key()], groups, { x: 1.25, y: 1.25 })).toEqual({ type: 'group', groupId: 'front' })
    expect(hitTestEditor([key()], groups, { x: 3, y: 3 })).toEqual({ type: 'background' })
  })
  it('uses the full padded/name Group bounds and frontmost Group order', () => {
    expect(hitTestEditor([], groups, { x: -.2, y: -.2 })).toEqual({ type: 'group', groupId: 'front' })
    expect(hitTestEditor([], [...groups].reverse(), { x: -.2, y: -.2 })).toEqual({ type: 'group', groupId: 'back' })
  })
  it('has no Group target when effective showGroups=false supplies no visual areas', () => {
    expect(hitTestEditor([], [], { x: .25, y: .25 })).toEqual({ type: 'background' })
  })
})
