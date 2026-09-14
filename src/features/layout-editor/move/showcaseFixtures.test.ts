import { describe, expect, it } from 'vitest'
import { localShapeBounds } from '../../../core/geometry/keyShape'
import { mmToU } from '../../../core/units/measurement'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { createMoveShowcaseCases } from './showcaseFixtures'

const cases = createMoveShowcaseCases()

describe('Phase 9B Showcase coverage', () => {
  it('keeps every fixture valid and includes all manual-review scenarios', () => {
    for (const item of cases) expect(validateKeyboardLayout(item.layout).filter(issue => issue.severity === 'error')).toEqual([])
    expect(cases.map(item => item.id)).toEqual(expect.arrayContaining([
      'multi-click', 'multi-drag', 'free', 'grid-025', 'relative-025', 'eighth', 'non-square', 'mm',
      'group', 'rotated', 'iso', 'negative', 'zoom-pan', 'cancel',
    ]))
  })

  it('starts both click/drag intent cases from the same A B C selection', () => {
    for (const id of ['multi-click', 'multi-drag']) {
      const item = cases.find(candidate => candidate.id === id)!
      expect(item.layout.keys.map(key => key.id)).toEqual(['A', 'B', 'C'])
      expect(item.initialSelection).toEqual({ selectedKeyIds: ['A', 'B', 'C'], activeKeyId: 'C' })
    }
  })

  it('contains formal snap variants including 0.125u, non-square and 18×17mm', () => {
    expect(cases.find(item => item.id === 'eighth')!.layout.editor.gridSpacing).toEqual({ x: .125, y: .125 })
    expect(cases.find(item => item.id === 'non-square')!.layout.editor.gridSpacing).toEqual({ x: .25, y: .125 })
    const mm = cases.find(item => item.id === 'mm')!.layout
    expect(mm.editor).toMatchObject({ measurementUnit: 'mm', gridSpacing: { x: mmToU(18), y: mmToU(17) } })
    expect(['free', 'grid', 'relative-grid'].map(id => cases.find(item => item.id === (id === 'grid' ? 'grid-025' : id === 'relative-grid' ? 'relative-025' : id))!.layout.editor.snapMode))
      .toEqual(['free', 'grid', 'relative-grid'])
  })

  it('reuses the canonical left-projecting ISO Enter Formal Shape', () => {
    const shape = cases.find(item => item.id === 'iso')!.layout.keys[0].shape
    expect(shape).toEqual({ primary: { width: 1.25, height: 2 },
      secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }, stepped: false })
    expect(localShapeBounds(shape)).toEqual({ minX: -.25, minY: 0, maxX: 1.25, maxY: 2 })
  })

  it('has Group, rotated and negative-coordinate Move fixtures', () => {
    expect(cases.find(item => item.id === 'group')!.layout.keys.filter(key => key.groupId === 'moving-group')).toHaveLength(2)
    expect(cases.find(item => item.id === 'rotated')!.layout.keys.map(key => key.rotation)).toEqual([15, 45])
    expect(cases.find(item => item.id === 'negative')!.layout.keys.every(key => key.position.x < 0)).toBe(true)
  })
})
