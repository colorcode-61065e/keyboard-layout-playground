import { describe, expect, it } from 'vitest'
import { beginGesture, commitGesture, updateGesture } from '../../../core/editor/gesture'
import { createDefaultKey } from '../../../core/model/defaults'
import { mmToU } from '../../../core/units/measurement'
import { computeRenderedGridSpacing } from '../../../core/viewport/grid'

function move(snapMode: 'free' | 'grid' | 'relative-grid', gridSpacing: { x: number; y: number },
  startPosition: { x: number; y: number }, delta: { x: number; y: number }) {
  const key = createDefaultKey({ id: 'anchor', position: startPosition, primary: { width: 1, height: 1 } })
  const runtime = beginGesture([key], ['anchor'], 1, { x: 0, y: 0 }, { kind: 'move', anchorKeyId: 'anchor', snapMode, gridSpacing })
  const result = commitGesture(runtime, delta)
  if (result.status !== 'committed') throw new Error('Expected committed Move')
  return result.after[0].position
}

describe('Phase 9B snap integration', () => {
  it('supports free, absolute grid and relative-grid without rounding raw free coordinates', () => {
    expect(move('free', { x: .25, y: .25 }, { x: 1.137, y: -.113 }, { x: .123456789, y: -.234567891 }))
      .toEqual({ x: 1.260456789, y: -.347567891 })
    expect(move('grid', { x: .25, y: .25 }, { x: 1.137, y: -.113 }, { x: .2, y: -.2 }))
      .toEqual({ x: 1.25, y: -.25 })
    expect(move('relative-grid', { x: .25, y: .25 }, { x: 1.137, y: -.113 }, { x: .2, y: -.2 }))
      .toEqual({ x: 1.387, y: -.363 })
  })

  it.each([
    [{ x: .125, y: .125 }, { x: .1875, y: -.1875 }, { x: .25, y: -.25 }],
    [{ x: .25, y: .125 }, { x: .13, y: -.07 }, { x: .25, y: -.125 }],
    [{ x: mmToU(18), y: mmToU(17) }, { x: mmToU(10), y: -mmToU(9) }, { x: mmToU(18), y: -mmToU(17) }],
  ] as const)('snaps X/Y independently for grid %o', (grid, delta, expected) => {
    const actual = move('relative-grid', grid, { x: -3.07, y: 2.03 }, delta)
    expect(actual.x).toBeCloseTo(-3.07 + expected.x, 12)
    expect(actual.y).toBeCloseTo(2.03 + expected.y, 12)
  })

  it('snapshots mode/spacing at begin and ignores the adaptive rendered Grid multiplier', () => {
    const key = createDefaultKey({ id: 'anchor', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
    const formal = { x: .125, y: .125 }
    const rendered = computeRenderedGridSpacing(formal, 8)
    expect(rendered.multiplier).toBeGreaterThan(1)
    const initial = beginGesture([key], ['anchor'], 1, { x: 0, y: 0 }, {
      kind: 'move', anchorKeyId: 'anchor', snapMode: 'relative-grid', gridSpacing: formal,
    })
    const settingsChangedElsewhere = { snapMode: 'grid' as const, gridSpacing: rendered }
    expect(settingsChangedElsewhere.gridSpacing.x).not.toBe(formal.x)
    let runtime = initial
    for (let index = 0; index < 100; index++) runtime = updateGesture(runtime, { x: index / 100, y: -index / 200 })
    const direct = commitGesture(initial, { x: .19, y: -.19 })
    const routed = commitGesture(runtime, { x: .19, y: -.19 })
    expect(routed).toEqual(direct)
    expect(routed.status).toBe('committed')
    if (routed.status === 'committed') expect(routed.after[0].position).toEqual({ x: .25, y: -.25 })
  })
})
