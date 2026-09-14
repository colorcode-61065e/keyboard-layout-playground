import { describe, expect, it } from 'vitest'
import { localShapeBounds } from '../../../core/geometry/keyShape'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { createSelectionShowcaseCases } from './showcaseFixtures'

const cases = createSelectionShowcaseCases()
describe('Phase 9A Showcase coverage', () => {
  it('keeps every fixture a valid Internal Model', () => {
    for (const item of cases) expect(validateKeyboardLayout(item.layout).filter(issue => issue.severity === 'error')).toEqual([])
  })
  it('includes all required interactive review cases', () => {
    expect(cases.map(item => item.id)).toEqual(expect.arrayContaining([
      'unselected', 'hover', 'selected', 'active', 'multi', 'rotation', 'iso', 'overlap',
      'group', 'group-hidden', 'zoom-pan', 'negative', 'themed-jewel',
    ]))
  })
  it('contains ISO compound, overlapping order, rotation and negative geometry', () => {
    const isoShape = cases.find(item => item.id === 'iso')!.layout.keys[0].shape
    expect(isoShape).toEqual({
      primary: { width: 1.25, height: 2 },
      secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 },
      stepped: false,
    })
    expect(localShapeBounds(isoShape)).toEqual({ minX: -.25, minY: 0, maxX: 1.25, maxY: 2 })
    expect(cases.find(item => item.id === 'overlap')!.layout.keys.map(key => key.id)).toEqual(['back', 'middle', 'front'])
    expect(cases.find(item => item.id === 'rotation')!.layout.keys.map(key => key.rotation)).toEqual([15, 45, 90])
    expect(cases.find(item => item.id === 'negative')!.layout.keys.every(key => key.position.x < 0)).toBe(true)
  })
  it('uses the real effective Group visibility contract', () => {
    const visible = cases.find(item => item.id === 'group')!.layout
    const hidden = cases.find(item => item.id === 'group-hidden')!.layout
    expect(computeLayoutVisual(visible).groups).toHaveLength(1)
    expect(computeLayoutVisual(hidden).groups).toHaveLength(0)
  })
  it('includes Group-themed Standard and JEWEL Keys with multi-selection', () => {
    const item = cases.find(item => item.id === 'themed-jewel')!
    expect(item.layout.keys.map(key => key.keycapStyle.profile)).toEqual(['DCS', 'JEWEL'])
    expect(item.initialSelection?.selectedKeyIds).toEqual(['theme-standard', 'theme-jewel'])
  })
})
