import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { importToml } from './import'
import { expandRun } from './run'
import type { RawKey, RawRun } from './types'
import { rotatePoint, addPoints, subtractPoints } from '../../geometry/point'
import type { Key } from '../../model/layout'

function runKeys(attributes: string, items = '[{size = [2,3]}, {size = [1,2]}, {size = [3,1]}]') {
  const result = importToml(`version = 1\n[[run]]\nstart = [-2,-3]\n${attributes}\nkeys = ${items}`)
  expect(result.ok, JSON.stringify(result.issues)).toBe(true)
  if (!result.ok) throw new Error('Expected success')
  return result.layout
}
const directions = [
  ['row', 'row', true, false], ['-row', '-row', true, true], ['column', 'column', false, false], ['-column', '-column', false, true],
  ['x', 'row', true, false], ['-x', '-row', true, true], ['y', 'column', false, false], ['-y', '-column', false, true],
] as const

describe.each(directions)('direction %s', (input, canonical, horizontal, negative) => {
  it('normalizes aliases and uses explicit pitch independently of sizes', () => {
    const layout = runKeys(`direction = "${input}"\npitch = 1.25`)
    expect(layout.tomlRunHints![0].direction).toBe(canonical)
    expect(layout.keys.map(k => k.position)).toEqual([0, 1, 2].map(i => ({ x: -2 + (horizontal ? i * 1.25 * (negative ? -1 : 1) : 0), y: -3 + (horizontal ? 0 : i * 1.25 * (negative ? -1 : 1)) })))
  })
  it('uses current sizes for positive steps and next sizes for negative steps', () => {
    const keys = runKeys(`direction = "${input}"`).keys
    const steps = horizontal ? (negative ? [0, -1, -4] : [0, 2, 3]) : (negative ? [0, -2, -3] : [0, 3, 5])
    expect(keys.map(k => k.position)).toEqual(steps.map(step => ({ x: -2 + (horizontal ? step : 0), y: -3 + (horizontal ? 0 : step) })))
  })
})
it.each(['row', '-row'])('does not accumulate individual offsets in %s', direction => {
  const withOffset = runKeys(`direction = "${direction}"`, '["A", {legend = "B", offset = [0.5,-0.25]}, "C"]')
  const without = runKeys(`direction = "${direction}"`, '["A", "B", "C"]')
  expect(withOffset.keys[0].position).toEqual(without.keys[0].position)
  expect(withOffset.keys[1].position).toEqual(addPoints(without.keys[1].position, { x: 0.5, y: -0.25 }))
  expect(withOffset.keys[2].position).toEqual(without.keys[2].position)
})

describe.each([0, 15, 90, -15, 450])('run rotation %s', rotation => {
  it.each(['"start"', '"start-right"', '[0.5,-1]'])('uses rotation origin %s before offsets', origin => {
    const layout = runKeys(`rotation = ${rotation}\nrotation_origin = ${origin}`, '[{size = [2,3], offset = [0.25,-0.5]}, {size = [1,2], rotation_offset = 10}, {size = [3,1]}]')
    const pivot = origin === '"start"' ? { x: -2, y: -3 } : origin === '"start-right"' ? { x: 0, y: -3 } : { x: -1.5, y: -4 }
    const positions = [{ x: -1.75, y: -3.5 }, { x: 0, y: -3 }, { x: 1, y: -3 }]
    layout.keys.forEach((key, i) => {
      const expected = addPoints(pivot, rotatePoint(subtractPoints(positions[i], pivot), rotation))
      expect(key.position.x).toBeCloseTo(expected.x, 12)
      expect(key.position.y).toBeCloseTo(expected.y, 12)
      expect(key.rotation).toBe(((rotation + (i === 1 ? 10 : 0)) % 360 + 360) % 360)
    })
  })
})
it('adds default base rotation, run rotation and item rotation_offset exactly once', () => {
  const result = importToml(`version = 1\n[defaults.key]\nrotation = 350\n[[run]]\nstart = [0,0]\nrotation = 15\nkeys = [{rotation_offset = 10}, {}]`)
  expect(result.ok).toBe(true)
  if (result.ok) {
    expect(result.layout.keys.map(k => k.rotation)).toEqual([15, 5])
    expect(result.layout.keys[0].position).toEqual({ x: 0, y: 0 })
    expect(result.layout.keys[1].position.x).toBeCloseTo(Math.cos(Math.PI / 12), 12)
    expect(result.layout.keys[1].position.y).toBeCloseTo(Math.sin(Math.PI / 12), 12)
  }
})
it('supports per-item Secondary and KLE while retaining shorthand legends', () => {
  const layout = runKeys('', '["A", {legend = "B", secondary = { offset = [-0.25,0], size = [1.5,1] }, kle = { nub = true, legend_html = { front_center = "<b>B</b>" } }}]')
  expect(layout.keys[0].legend.text).toEqual({ center: 'A' })
  expect(layout.keys[1].shape.secondary).toEqual({ offsetX: -0.25, offsetY: 0, width: 1.5, height: 1 })
  expect(layout.keys[1].kleSemantic).toEqual({ nub: true })
  expect(layout.keys[1].legend.kleHtml).toEqual({ 'front-center': '<b>B</b>' })
})
it('rejects start-right without a first key rather than inventing a width', () => {
  expect(importToml('version = 1\n[[run]]\nstart = [0,0]\nrotation_origin = "start-right"\nkeys = []')).toMatchObject({ ok: false, issues: [{ code: 'toml.origin_requires_key' }] })
})
it('allows an empty run with a defined start pivot and an empty hint', () => {
  const layout = runKeys('', '[]')
  expect(layout.keys).toEqual([])
  expect(layout.tomlRunHints).toEqual([{ keyIds: [], direction: 'row', sourceOrder: 0 }])
})
it('rejects overflow produced by expansion through Semantic Validation', () => {
  const result = importToml('version = 1\n[[run]]\nstart = [1e308,0]\npitch = 1e308\nkeys = ["A","B"]')
  expect(result.ok).toBe(false)
  expect(result.issues.some(i => i.code === 'number.non_finite')).toBe(true)
})
it('preserves distances under run rotation (finite, bounded fast-check inputs)', () => {
  const finite = (min: number, max: number) => fc.double({ min, max, noNaN: true, noDefaultInfinity: true })
  const item = fc.record({ width: finite(0.1, 5), height: finite(0.1, 5), x: finite(-1, 1), y: finite(-1, 1) })
  fc.assert(fc.property(fc.array(item, { minLength: 2, maxLength: 12 }), finite(-1000, 1000), finite(-1000, 1000), finite(-1440, 1440), fc.constantFrom('row', '-row', 'column', '-column'), (values, x, y, rotation, direction) => {
    const items: RawKey[] = values.map(v => ({ offset: [v.x, v.y] }))
    const keys: Key[] = values.map((v, i) => ({ id: `k-${i}`, position: { x: 0, y: 0 }, rotation: 0, shape: { primary: { width: v.width, height: v.height }, stepped: false }, keycapStyle: { profile: 'DSA', color: '#F5F3ED' }, legend: { text: {}, colors: {}, sizes: {} }, tagIds: [] }))
    const run: Omit<RawRun, 'pitch'> = { start: [x, y], direction, rotation_origin: 'start-right', keys: items }
    const before = expandRun(run, keys, items)
    const after = expandRun({ ...run, rotation }, keys, items)
    for (let i = 1; i < keys.length; i++) {
      const distance = (list: Key[]) => Math.hypot(list[i].position.x - list[0].position.x, list[i].position.y - list[0].position.y)
      expect(distance(after)).toBeCloseTo(distance(before), 8)
    }
  }), { seed: 20260909, numRuns: 500 })
})
