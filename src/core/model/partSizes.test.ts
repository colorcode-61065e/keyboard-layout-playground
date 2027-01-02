import { describe, expect, it } from 'vitest'
import { mmToU } from '../units/measurement'
import { createDefaultTrackball } from './defaults'
import { BOARD_TYPES, boardTypeOf, trackballBaseGuide, trackballHasBase } from './partSizes'

describe('the base that goes with a ball', () => {
  it.each([[34, 2.5], [25, 2], [19, 1.75], [14, 1], [12, 1], [10, 1]])('of %smm is %su square', (mm, side) => {
    expect(trackballBaseGuide(mmToU(mm))).toEqual({ width: side, height: side })
  })
  // (diameter + 15mm) to the nearest 0.25u.
  it.each([[55, 3.75], [40, 3], [20, 1.75], [16, 1.75], [8, 1.25], [1, .75]])('of another, %smm, is %su square', (mm, side) => {
    expect(trackballBaseGuide(mmToU(mm))).toEqual({ width: side, height: side })
  })
  it('is there unless it is exactly as large as the ball', () => {
    const ball = createDefaultTrackball({ id: 't', position: { x: 0, y: 0 } }), side = ball.circle.diameter
    const has = (width: number, height: number) => trackballHasBase({ ...ball, shape: { primary: { width, height }, stepped: false } })
    expect([trackballHasBase(ball), has(side, side), has(side, side + .01), has(Number(side.toFixed(6)), Number(side.toFixed(6)))]).toEqual([true, false, true, false])
  })
})

it('tells the type of a board by its size alone', () => {
  for (const type of BOARD_TYPES) expect(boardTypeOf({ width: mmToU(type.widthMm), height: mmToU(type.heightMm) })).toBe(type)
  expect(boardTypeOf({ width: mmToU(33), height: mmToU(18) })).toBeUndefined()
  expect(boardTypeOf({ width: mmToU(18), height: mmToU(33.1) })).toBeUndefined()
})
