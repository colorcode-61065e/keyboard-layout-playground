import { describe, expect, it } from 'vitest'
import { dragDistancePx, hasReachedMoveThreshold, MOVE_DRAG_THRESHOLD_PX, moveDragThresholdPx } from './moveIntent'

describe('screen-pixel Move intent threshold', () => {
  it('uses 4px for mouse/pen and 8px for touch', () => {
    expect(MOVE_DRAG_THRESHOLD_PX).toEqual({ mouse: 4, pen: 4, touch: 8 })
    expect(moveDragThresholdPx('mouse')).toBe(4)
    expect(moveDragThresholdPx('pen')).toBe(4)
    expect(moveDragThresholdPx('touch')).toBe(8)
  })
  it.each([
    ['zero', { x: 0, y: 0 }, false],
    ['just before', { x: 3.999, y: 0 }, false],
    ['exactly', { x: 4, y: 0 }, true],
    ['beyond positive', { x: 4.001, y: 0 }, true],
    ['beyond negative', { x: -4.001, y: 0 }, true],
    ['diagonal below', { x: 2.8, y: -2.8 }, false],
    ['diagonal exact', { x: -Math.sqrt(8), y: Math.sqrt(8) }, true],
  ] as const)('%s mouse displacement', (_name, current, expected) => {
    expect(hasReachedMoveThreshold({ x: 0, y: 0 }, current, 'mouse')).toBe(expected)
  })
  it('keeps the threshold in px independently of World scale', () => {
    expect(dragDistancePx({ x: 120, y: -30 }, { x: 123, y: -34 })).toBe(5)
    expect(hasReachedMoveThreshold({ x: 120, y: -30 }, { x: 126, y: -34 }, 'touch')).toBe(false)
    expect(hasReachedMoveThreshold({ x: 120, y: -30 }, { x: 128, y: -30 }, 'touch')).toBe(true)
  })
  it('does not activate from non-finite coordinates', () => {
    expect(hasReachedMoveThreshold({ x: 0, y: 0 }, { x: Infinity, y: 0 }, 'mouse')).toBe(false)
  })
})
