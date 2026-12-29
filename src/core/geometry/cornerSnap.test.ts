import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { previewMove } from '../editor/preview'
import { createDefaultKey } from '../model/defaults'
import { mmToU } from '../units/measurement'
import { keyPrimaryWorldVertices } from './selection'
import { snapRotatedCorners } from './snap'

const GRID_4_25MM = { x: mmToU(4.25), y: mmToU(4.25) }
const KEY_17MM = 0.8924
const origin = { x: 0, y: 0 }

function key(width: number, height = 1, rotation = 0, position = origin, id = 'a') {
  return { ...createDefaultKey({ id, position, primary: { width, height } }), rotation }
}
function drag(target: ReturnType<typeof key>, delta: { x: number; y: number }, gridSpacing: { x: number; y: number }) {
  const { geometry, snappedCorner } = previewMove([target], origin, delta, { snapMode: 'grid', gridSpacing, anchorKeyId: target.id })
  return { position: geometry[0].position, corner: snappedCorner!, vertices: keyPrimaryWorldVertices(geometry[0]) }
}
const onGrid = (value: number, step: number) => Math.abs(value / step - Math.round(value / step)) * step < 1e-9

describe('grid snap of a key to the nearest of its four corners', () => {
  it('stops a 1.5u key on a 1u grid with either side aligned', () => {
    const grid = { x: 1, y: 1 }
    expect(drag(key(1.5), { x: .1, y: 0 }, grid)).toMatchObject({ position: { x: 0, y: 0 }, corner: { x: 0, y: 0 } })
    expect(drag(key(1.5), { x: .4, y: 0 }, grid)).toMatchObject({ position: { x: .5, y: 0 }, corner: { x: 2, y: 0 } })
    expect(drag(key(1.5), { x: .9, y: 0 }, grid)).toMatchObject({ position: { x: 1, y: 0 }, corner: { x: 1, y: 0 } })
    expect(drag(key(1, 1.5), { x: 0, y: .4 }, grid)).toMatchObject({ position: { x: 0, y: .5 }, corner: { x: 0, y: 2 } })
  })
  it('puts the right side of a 1u key on a 4.25mm grid', () => {
    const target = -4 * GRID_4_25MM.x
    const moved = drag(key(1), { x: target - 1 + .01, y: 0 }, GRID_4_25MM)
    expect(moved.position.x + 1).toBeCloseTo(target, 12)
    expect(moved.corner.x).toBeCloseTo(target, 12)
    expect(moved.corner.y).toBe(0)
  })
  it('always stops a 17mm key by its top-left corner on a 4.25mm grid', () => {
    for (let step = -400; step <= 400; step++) {
      const { position, corner } = drag(key(KEY_17MM, KEY_17MM), { x: step * .0123, y: -step * .0077 }, GRID_4_25MM)
      expect(corner).toEqual(position)
      expect(onGrid(position.x, GRID_4_25MM.x) && onGrid(position.y, GRID_4_25MM.y)).toBe(true)
    }
  })
  it('decides X and Y separately, so a clear win on X does not bring the 17mm difference into Y', () => {
    const target = -4 * GRID_4_25MM.x
    const { position } = drag(key(1, KEY_17MM), { x: target - 1, y: .01 }, GRID_4_25MM)
    expect(position.x + 1).toBeCloseTo(target, 12)
    expect(position.y).toBe(0)
  })
  it.each([90, 180, 270])('uses the sides as they are on screen at %s degrees', rotation => {
    const { vertices, corner } = drag(key(1.5, 1, rotation, { x: .3, y: .2 }), { x: .15, y: .1 }, { x: .4, y: .4 })
    expect(onGrid(corner.x, .4) && onGrid(corner.y, .4)).toBe(true)
    expect(vertices.some(vertex => Math.hypot(vertex.x - corner.x, vertex.y - corner.y) < 1e-9)).toBe(true)
  })
  it('puts the adopted vertex of a 15 degree key on a grid point, and that is the nearest one', () => {
    const adopted = new Set<number>()
    for (let step = 0; step < 60; step++) {
      const delta = { x: step * .031, y: step * .017 }
      const start = key(1, 1, 15)
      const { vertices, corner, position } = drag(start, delta, { x: .25, y: .25 })
      expect(onGrid(corner.x, .25) && onGrid(corner.y, .25)).toBe(true)
      const index = vertices.findIndex(vertex => Math.hypot(vertex.x - corner.x, vertex.y - corner.y) < 1e-9)
      expect(index).toBeGreaterThanOrEqual(0)
      adopted.add(index)
      const distance = Math.hypot(position.x - delta.x, position.y - delta.y)
      for (const vertex of keyPrimaryWorldVertices(start)) {
        const alone = snapRotatedCorners([vertex], delta, { x: .25, y: .25 }).translation
        expect(distance).toBeLessThanOrEqual(Math.hypot(alone.x - delta.x, alone.y - delta.y) + .001 + 1e-9)
      }
    }
    expect(adopted.size).toBe(4)
  })
  it('keeps the rotation origin when another vertex is nearer by less than the margin', () => {
    const grid = { x: 1, y: 1 }
    expect(snapRotatedCorners([{ x: .1, y: 0 }, { x: .0995, y: 0 }], origin, grid).translation).toEqual({ x: -.1, y: 0 })
    expect(snapRotatedCorners([{ x: .1, y: 0 }, { x: .098, y: 0 }], origin, grid).translation).toEqual({ x: -.098, y: 0 })
  })
  it.each([
    ['left over right', key(1.5), { x: .25, y: 0 }],
    ['top over bottom', key(1, 1.5), { x: 0, y: .25 }],
    ['left and top over right and bottom', key(1.5, 1.5), { x: .25, y: .25 }],
    ['the top on screen of a 90 degree key', key(1.5, 1, 90), { x: 0, y: .25 }],
    ['the rotation origin of a 45 degree key', key(1, 1, 45), { x: (1 - Math.SQRT1_2) / 2, y: (1 - Math.SQRT1_2) / 2 }],
  ] as const)('at the same distance chooses %s', (_, target, delta) => {
    // Each pointer is halfway between the position the preferred corner asks for (0) and the one another corner asks for.
    const { position, corner, vertices } = drag(target, delta, { x: 1, y: 1 })
    expect(position.x).toBeCloseTo(0, 12)
    expect(position.y).toBeCloseTo(0, 12)
    const preferred = target.rotation === 45 ? vertices[0]
      : { x: Math.min(...vertices.map(vertex => vertex.x)), y: Math.min(...vertices.map(vertex => vertex.y)) }
    expect(corner.x).toBeCloseTo(preferred.x, 12)
    expect(corner.y).toBeCloseTo(preferred.y, 12)
  })
  it('snaps the corner of the dragged key and moves the others by the same amount', () => {
    const keys = [key(1, 1, 0, { x: -3.03, y: .4 }, 'other'), key(1.5, 1, 0, origin, 'dragged')]
    const { geometry, snappedCorner } = previewMove(keys, origin, { x: .45, y: 0 },
      { snapMode: 'grid', gridSpacing: { x: 1, y: 1 }, anchorKeyId: 'dragged' })
    expect(snappedCorner).toEqual({ x: 2, y: 0 })
    expect(geometry[0].position.x).toBeCloseTo(-2.53, 12)
    expect(geometry[0].position.y).toBe(.4)
    expect(geometry[1].position).toEqual({ x: .5, y: 0 })
  })
  it('property: moving the pointer one way never moves the key back', () => {
    const number = (min: number, max: number) => fc.double({ min, max, noNaN: true, noDefaultInfinity: true })
    fc.assert(fc.property(number(.2, 7), number(.2, 3), fc.constantFrom(0, 90, 180, 270), number(.05, 2), number(.05, 2),
      number(-20, 20), number(-20, 20), number(.0001, .05), (width, height, rotation, x, y, startX, startY, advance) => {
        const target = key(width, height, rotation, { x: startX, y: startY })
        let previous = { x: -Infinity, y: -Infinity }
        for (let step = 0; step < 40; step++) {
          const { position } = drag(target, { x: step * advance, y: step * advance }, { x, y })
          expect(position.x).toBeGreaterThanOrEqual(previous.x - 1e-9)
          expect(position.y).toBeGreaterThanOrEqual(previous.y - 1e-9)
          previous = position
        }
      }), { seed: 20261229, numRuns: 500 })
  })
})
