import { afterEach, expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../model/defaults'
import { exportToml } from './export'
import * as serializer from './serialize'

// Fault injection checks the safety net, not just the normal serializer's happy path.
afterEach(() => vi.restoreAllMocks())
it.each([
  ['metadata', 'author = "author"\n'],
  ['legend', 'legend_color = "#123456"\n'],
  ['mount', 'switch_mount = "alps"\n'],
  ['secondary', 'secondary = { offset = [-0.25, 0], size = [1.5, 1] }\n'],
  ['KLE', 'kle = { nub = true }\n'],
])('rejects final serializer omission of %s rather than comparing two equally incomplete serializations', (_, dropped) => {
  const key = createDefaultKey({ id: 'a', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 }, secondary: { offsetX: -0.25, offsetY: 0, width: 1.5, height: 1 } })
  key.legend.defaultColor = '#123456'
  key.switchMount = 'alps'
  key.kleSemantic = { nub: true }
  const layout = { ...createDefaultLayout({ name: 'N', author: 'author' }), keys: [key] }
  const before = structuredClone(layout)
  const original = serializer.serializeLayout
  vi.spyOn(serializer, 'serializeLayout').mockImplementation((...args) => original(...args).replace(dropped, ''))
  const result = exportToml(layout)
  expect(result).toMatchObject({ ok: false, issues: expect.arrayContaining([expect.objectContaining({ code: 'toml.export.round_trip', severity: 'error' })]) })
  expect(result).not.toHaveProperty('text')
  expect(layout).toEqual(before)
})
it('rejects final serializer key reordering', () => {
  const keys = ['a', 'b'].map(id => createDefaultKey({ id, position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } }))
  const original = serializer.serializeLayout
  vi.spyOn(serializer, 'serializeLayout').mockImplementation((model, runs, prefix) => original({ ...model, keys: [...model.keys].reverse() }, runs, prefix))
  expect(exportToml({ ...createDefaultLayout({ name: '' }), keys })).toMatchObject({ ok: false, issues: expect.arrayContaining([expect.objectContaining({ code: 'toml.export.round_trip' })]) })
})
it('returns a stable Export Error when final text cannot be imported', () => {
  vi.spyOn(serializer, 'serializeLayout').mockReturnValue('version = 1.0\n')
  expect(exportToml(createDefaultLayout({ name: '' }))).toMatchObject({ ok: false, issues: expect.arrayContaining([expect.objectContaining({ code: 'toml.export.reimport', severity: 'error' })]) })
})
