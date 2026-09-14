import { describe, expect, it } from 'vitest'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { createPropertyShowcaseCases } from './showcaseFixtures'

describe('Phase 11A showcase coverage', () => {
  const cases = createPropertyShowcaseCases()
  it('keeps dedicated u/mm, ISO, profile, invalid colors, multi and empty fixtures', () => {
    expect(cases.map(item => item.id)).toEqual(['formal-u', 'measurement-mm', 'secondary', 'profile', 'warnings', 'jewel-warning', 'multi', 'none'])
    expect(cases.find(item => item.id === 'measurement-mm')!.layout.editor.measurementUnit).toBe('mm')
    expect(cases.find(item => item.id === 'secondary')!.layout.keys[0].shape.secondary).toBeDefined()
    expect(cases.find(item => item.id === 'multi')!.initialSelection!.selectedKeyIds).toHaveLength(3)
    expect(cases.find(item => item.id === 'none')!.initialSelection).toBeUndefined()
  })

  it('contains Warning-only invalid Standard and JEWEL values without fixture normalization', () => {
    for (const id of ['warnings', 'jewel-warning']) {
      const item = cases.find(value => value.id === id)!
      const issues = validateKeyboardLayout(item.layout)
      expect(issues.length).toBeGreaterThan(0)
      expect(issues.every(issue => issue.severity === 'warning')).toBe(true)
    }
    expect(cases.find(item => item.id === 'warnings')!.layout.keys[0].keycapStyle).toMatchObject({ color: 'red' })
    expect(cases.find(item => item.id === 'jewel-warning')!.layout.keys[0].keycapStyle).toMatchObject({ baseColor: 'invalid base', stoneColor: '#8A63A8' })
  })
})
