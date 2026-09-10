import { expect, it } from 'vitest'
import { createDefaultLayout } from '../model/defaults'
import { validateKeyboardLayout } from './layout'
it.each(['x', 'y'] as const)('validates %s independently', axis => {
  for (const value of [.05, .125]) {
    const layout = createDefaultLayout({ name: '' })
    layout.editor.gridSpacing[axis] = value
    expect(validateKeyboardLayout(layout)).toEqual([])
  }
  for (const value of [.049, 0, -1, NaN, Infinity, -Infinity]) {
    const layout = createDefaultLayout({ name: '' })
    layout.editor.gridSpacing[axis] = value
    expect(validateKeyboardLayout(layout)).toContainEqual(expect.objectContaining({ severity: 'error', path: 'editor.gridSpacing.' + axis }))
  }
})
it.each(['u', 'mm'] as const)('accepts %s preference without changing geometry', measurementUnit => {
  const layout = createDefaultLayout({ name: '' })
  layout.editor.measurementUnit = measurementUnit
  expect(validateKeyboardLayout(layout)).toEqual([])
})
it('default layouts own both spacing axes independently', () => {
  const a = createDefaultLayout({ name: '' }), b = createDefaultLayout({ name: '' })
  a.editor.gridSpacing.y = 9
  expect(b.editor.gridSpacing).toEqual({ x: .25, y: .25 })
})
