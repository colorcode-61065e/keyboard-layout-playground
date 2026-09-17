import { expect, it } from 'vitest'
import { createDefaultKey, createEmptyLegend } from './defaults'
import { importToml } from '../io/toml/import'
import { importKle } from '../io/kle/import'
import { computeKeyVisual } from '../rendering/keyVisual'
import { resolveLegendSize, legendSizeToU } from '../rendering/legendLayout'

it.each([1, .84, .89, 2])('new %su GUI Key explicitly starts at 5', width => {
  const key = createDefaultKey({ id: 'new', position: { x: 0, y: 0 }, primary: { width, height: 1 } })
  expect(key.legend.defaultSize).toBe(5)
  key.legend.text.center = 'A'
  expect(computeKeyVisual(key).legends[0].fontSize).toBe(legendSizeToU(5))
})
it.each([3, undefined])('cloning existing Legend %s preserves raw data without using creation defaults', size => {
  const key = createDefaultKey({ id: 'existing', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
  key.legend = createEmptyLegend()
  if (size !== undefined) key.legend.defaultSize = size
  const copy = structuredClone(key)
  expect(copy.legend).toEqual(key.legend)
  expect(copy.legend.defaultSize).toBe(size)
  expect(resolveLegendSize(copy.legend, 'center')).toBe(3)
})
it('TOML Import omissions stay unset; explicit 5 and position overrides retain their meaning', () => {
  const result = importToml('version = 1\n[[key]]\nposition = [0,0]\nlegend = "A"')
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  const key = result.layout.keys[0]
  expect(key.legend.defaultSize).toBeUndefined()
  expect(computeKeyVisual(key).legends[0].fontSize).toBe(legendSizeToU(3))
  key.legend.defaultSize = 5
  expect(resolveLegendSize(key.legend, 'center')).toBe(5)
  key.legend.sizes.center = 2
  expect(resolveLegendSize(key.legend, 'center')).toBe(2)
})
it('KLE omission retains the existing KLE default 3; explicit size is preserved, never injecting GUI 5', () => {
  for (const [text, size] of [['[["A"]]', 3], ['[[{"f":5},"A"]]', 5]] as const) {
    const result = importKle(text)
    if (!result.ok) throw new Error(JSON.stringify(result.issues))
    expect(result.layout.keys[0].legend.defaultSize).toBe(size)
  }
})

it('TOML explicit legend_size 5 survives Import', () => {
  const result = importToml('version = 1\n[[key]]\nposition = [0,0]\nlegend = "A"\nlegend_size = 5')
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  expect(result.layout.keys[0].legend.defaultSize).toBe(5)
})
