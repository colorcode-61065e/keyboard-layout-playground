import { describe, expect, it } from 'vitest'
import { touchPaletteIntent, TOUCH_PALETTE_DIRECTION_RATIO, liftedTouchClientPoint } from './touchPlacement'

describe('touch palette intent', () => {
  it('shares the touch 8 CSS pixel threshold and keeps below-threshold motion pending', () => {
    expect(touchPaletteIntent({ x: 0, y: 0 }, { x: 0, y: -7.99 }, -1)).toBe('pending')
    expect(touchPaletteIntent({ x: 0, y: 0 }, { x: 0, y: -8 }, -1)).toBe('drag')
  })
  it.each([-1, 1] as const)('only the Canvas direction %s becomes a drag', direction => {
    expect(touchPaletteIntent({ x: 30, y: 100 }, { x: 30, y: 100 + direction * 20 }, direction)).toBe('drag')
    expect(touchPaletteIntent({ x: 30, y: 100 }, { x: 30, y: 100 - direction * 20 }, direction)).toBe('pending')
  })
  it.each([-30, 30])('recognizes horizontal native scrolling to %s', x => {
    expect(touchPaletteIntent({ x: 0, y: 0 }, { x, y: 5 }, -1)).toBe('scroll')
  })
  it.each([{ x: 15, y: -15 }, { x: 15, y: -12 }, { x: 15, y: -18 }])('keeps ambiguous diagonal $x / $y pending', point => {
    expect(touchPaletteIntent({ x: 0, y: 0 }, point, -1)).toBe('pending')
  })
  it('centralizes the intent direction ratio and applies its exact boundary', () => {
    expect(TOUCH_PALETTE_DIRECTION_RATIO).toBe(1.5)
    expect(touchPaletteIntent({ x: 0, y: 0 }, { x: 12, y: -18 }, -1)).toBe('drag')
    expect(touchPaletteIntent({ x: 0, y: 0 }, { x: 18, y: -12 }, -1)).toBe('scroll')
  })
})

describe('touch placement client correction', () => {
  it.each([.84, 1, 2])('lifts the Primary height %s so its bottom is 32 CSS pixels above the finger before snap', height => {
    const point = liftedTouchClientPoint({ x: 150, y: 300 }, height, { x: 0, y: 80 })!
    expect(point.x).toBe(150)
    expect(point.y + height * 80 / 2).toBe(268)
  })
  it('uses an actual transformed Y-axis vector and never a fixed zoom or device scale', () => {
    expect(liftedTouchClientPoint({ x: -10, y: 100 }, 2, { x: 30, y: 40 })).toEqual({ x: -10, y: 18 })
    expect(liftedTouchClientPoint({ x: -10, y: 100 }, 2, { x: 0, y: 128 })).toEqual({ x: -10, y: -60 })
  })
  it.each([NaN, Infinity, 0, -1])('rejects invalid Primary height %s', height => {
    expect(liftedTouchClientPoint({ x: 0, y: 100 }, height, { x: 0, y: 64 })).toBeUndefined()
  })
  it('rejects zero/nonfinite transforms and coordinates', () => {
    expect(liftedTouchClientPoint({ x: 0, y: 100 }, 1, { x: 0, y: 0 })).toBeUndefined()
    expect(liftedTouchClientPoint({ x: 0, y: 100 }, 1, { x: Infinity, y: 64 })).toBeUndefined()
    expect(liftedTouchClientPoint({ x: NaN, y: 100 }, 1, { x: 0, y: 64 })).toBeUndefined()
  })
})
