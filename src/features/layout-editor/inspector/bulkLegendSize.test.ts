import { exportToml } from '../../../core/io/toml/export'
import { importToml } from '../../../core/io/toml/import'
import { exportKle } from '../../../core/io/kle/export'
import { importKle } from '../../../core/io/kle/import'
import { expect, it } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { commitKeyProperties } from '../../../core/editor/propertyTransaction'
import { createHistory } from '../../../core/editor/history'
import { undoGeometry, redoGeometry } from '../move/document'
import { bulkLegendSizeOperations, bulkValue, bulkLabel } from './bulkProperties'
const legendDefaultSizeSummary = (keys: ReturnType<typeof fixture>['keys']) => bulkLabel(bulkValue(keys.map(key => key.legend.defaultSize)))
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'

function fixture() {
  const layout = createDefaultLayout({ name: 'Bulk size' })
  layout.keys = [0, 1, 2].map(i => createDefaultKey({ id: 'key-' + i, position: { x: i, y: 0 }, primary: { width: 1, height: 1 } }))
  layout.keys.forEach(key => {
    // This regression fixture represents existing unset Keys, not new GUI Keys.
    delete key.legend.defaultSize
    key.legend.text.center = 'A'
    key.kleRoundTrip = { originalPosition: { ...key.position }, originalRotation: { x: 0, y: 0, angle: 0 } }
  })
  layout.tomlRunHints = [{ keyIds: layout.keys.map(key => key.id), direction: 'row', sourceOrder: 0 }]
  layout.kleRoundTrip = { originalRows: [['A', 'A', 'A']] }
  return layout
}
it('distinguishes equal, Mixed and undefined raw states, never formalizing built-in 3', () => {
  const { keys } = fixture()
  expect(legendDefaultSizeSummary(keys)).toBe('Unset')
  keys[0].legend.defaultSize = 3
  expect(legendDefaultSizeSummary(keys)).toBe('Mixed')
  keys.forEach(key => { key.legend.defaultSize = 3 })
  expect(legendDefaultSizeSummary(keys)).toBe('3')
  keys[1].legend.defaultSize = 5
  expect(legendDefaultSizeSummary(keys)).toBe('Mixed')
})
it.each([1, 2, 3, 4, 5, 6, 7, 8, 9])('applies %s atomically to selected keys only, preserves overrides and source hints', value => {
  const layout = fixture()
  layout.keys[0].legend.text['top-left'] = 'B'
  layout.keys[0].legend.sizes['top-left'] = 2
  const selected = layout.keys.slice(0, 2)
  const next = commitKeyProperties(layout, createHistory(), bulkLegendSizeOperations(selected, value))
  expect(next.status).toBe('committed')
  expect(next.history.past).toHaveLength(1)
  expect(next.layout.keys.map(key => key.legend.defaultSize)).toEqual([value, value, undefined])
  expect(next.layout.keys[0].legend.sizes['top-left']).toBe(2)
  expect(computeLayoutVisual(next.layout).keys[0].legends.find(legend => legend.position === 'top-left')?.fontSize).toBe(5 / 27)
  expect(next.layout.tomlRunHints).toEqual(layout.tomlRunHints)
  expect(next.layout.kleRoundTrip).toBe(layout.kleRoundTrip)
  expect(next.layout.keys.map(key => key.kleRoundTrip)).toEqual(layout.keys.map(key => key.kleRoundTrip))
  const undone = undoGeometry(next.layout, next.history)
  expect(undone.layout).toEqual(layout)
  expect(redoGeometry(undone.layout, undone.history).layout).toEqual(next.layout)
  const noop = commitKeyProperties(next.layout, next.history, bulkLegendSizeOperations(next.layout.keys.slice(0, 2), value))
  expect(noop.status).toBe('noop')
  expect(noop.history).toBe(next.history)
})
it.each([0, 10, 2.5, NaN, Infinity])('rejects invalid bulk size %s before constructing operations', value => {
  expect(() => bulkLegendSizeOperations(fixture().keys, value)).toThrow(RangeError)
})
it('validates the complete candidate without leaking partially changed keys', () => {
  const layout = fixture()
  layout.editor.groupOpacity = 2
  const history = createHistory()
  const next = commitKeyProperties(layout, history, bulkLegendSizeOperations(layout.keys, 5))
  expect(next.status).toBe('rejected')
  expect(next.layout).toBe(layout)
  expect(next.history).toBe(history)
})
it('revalidates an invalid affected Run Hint rather than retaining it blindly', () => {
  const layout = fixture()
  layout.tomlRunHints![0].keyIds = ['key-2', 'key-0', 'key-1']
  const next = commitKeyProperties(layout, createHistory(), bulkLegendSizeOperations(layout.keys, 5))
  expect(next.layout.tomlRunHints).toBeUndefined()
})

it.each(['TOML', 'KLE'])('round-trips bulk Default Size and position overrides through %s', format => {
   const layout = fixture()
   layout.keys[0].legend.text['top-left'] = 'B'
   layout.keys[0].legend.sizes['top-left'] = 2
   const result = commitKeyProperties(layout, createHistory(), bulkLegendSizeOperations(layout.keys, 5))
   expect(result.status).toBe('committed')
   const exported = format === 'TOML' ? exportToml(result.layout) : exportKle(result.layout)
   expect(exported.ok).toBe(true)
   if (!exported.ok) return
   const imported = format === 'TOML' ? importToml(exported.text) : importKle(exported.text)
   expect(imported.ok).toBe(true)
   if (!imported.ok) return
   expect(imported.layout.keys.map(key => key.legend.defaultSize)).toEqual([5, 5, 5])
   expect(imported.layout.keys[0].legend.sizes['top-left']).toBe(2)
   expect(imported.layout.keys[0].legend.text['top-left']).toBe('B')
 })
 