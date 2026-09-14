import { expect, it } from 'vitest'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { createTransformShowcaseCases } from './showcaseFixtures'

it('covers every Phase 10 visual/interaction review case with valid Formal Layouts', () => {
  const cases = createTransformShowcaseCases()
  expect(cases.map(item => item.id)).toEqual([
    'single-center', 'single-top-left', 'single-bottom-right', 'single-edge', 'numeric-rotation', 'iso-rotation',
    'multi-individual', 'selection-rotation', 'group-rotation', 'resize', 'resize-15', 'resize-45',
    'iso-resize', 'invalid-resize', 'numeric-resize', 'move-regression',
  ])
  cases.forEach(item => {
    expect(validateKeyboardLayout(item.layout).filter(issue => issue.severity === 'error')).toEqual([])
    expect(item.initialSelection.selectedKeyIds.every(id => item.layout.keys.some(key => key.id === id))).toBe(true)
  })
  expect(cases.find(item => item.id === 'multi-individual')?.initialTransformMode).toBe('rotate-individual')
  expect(cases.find(item => item.id === 'numeric-rotation')?.layout.keys[0].rotation).toBe(30)
  expect(cases.find(item => item.id === 'group-rotation')?.layout.groups).toHaveLength(1)
  expect(cases.find(item => item.id === 'iso-resize')?.layout.keys[0].shape.secondary)
    .toEqual({ offsetX: -.25, offsetY: 0, width: 1.5, height: 1 })
})
