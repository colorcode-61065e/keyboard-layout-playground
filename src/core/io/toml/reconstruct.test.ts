import { expect, it } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../model/defaults'
import type { Key, TomlRunDirection } from '../../model/layout'
import { rotateKeyAroundPivot } from '../../geometry/rotation'
import { importToml } from './import'
import { reconstructRuns } from './reconstruct'

function key(id: string, x: number, y = 0): Key {
  return createDefaultKey({ id, position: { x, y }, primary: { width: 1, height: 1 } })
}
function reconstruct(keys: Key[]) {
  return reconstructRuns({ ...createDefaultLayout({ name: '' }), keys }, (text, original) => {
    const imported = importToml(`version = 1\n${text}`)
    expect(imported.ok).toBe(true)
    if (!imported.ok) return false
    expect(imported.layout.keys.map(key => key.id)).toEqual(original.map(key => key.id))
    return true
  })
}
it.each([
  ['row', [[0, 0], [1, 0], [2, 0]]], ['-row', [[0, 0], [-1, 0], [-2, 0]]],
  ['column', [[0, 0], [0, 1], [0, 2]]], ['-column', [[0, 0], [0, -1], [0, -2]]],
] as const)('detects %s without changing model order', (direction, points) => {
  const result = reconstruct(points.map(([x, y], i) => key(String(i), x, y)))
  expect(result.prefixLength).toBe(3)
  expect(result.runs[0]).toContain(`direction = "${direction}"`)
  expect(result.runs[0]).not.toContain('pitch')
})
it('uses explicit pitch only when size adjacency cannot reproduce spacing', () => {
  expect(reconstruct([key('a', 0), key('b', 2), key('c', 4)]).runs[0]).toContain('pitch = 2')
})
it.each([1, 2])('does not infer a %s-key run', count => {
  const keys = Array.from({ length: count }, (_, i) => key(String(i), i))
  expect(reconstruct(keys)).toEqual({ runs: [], keys, prefixLength: 0 })
})
it('puts runs before independent keys, both in the order of the model', () => {
  const at = { a: [10, 7], b: [0, 0], c: [1, 0], d: [2, 0], e: [-4, 3], f: [5, 5], g: [5, 6], h: [5, 7] } as const
  const keys = Object.entries(at).map(([id, [x, y]]) => key(id, x, y))
  const result = reconstruct(keys)
  expect(result.runs.map(text => /direction = "(.*)"/.exec(text)![1])).toEqual(['row', 'column'])
  expect(result.keys.map(item => item.id).join('')).toBe('bcdfghae')
  expect(result.prefixLength).toBe(6)
  expect(keys.map(item => item.id).join('')).toBe('abcdefgh')
})
it('orders a hinted and a detected run by their first keys, not by sourceOrder', () => {
  const keys = [key('x', 9, 9), key('a', 0), key('b', 1), key('c', 2), key('y', -7, 4), key('d', 0, 5), key('e', 1, 5), key('f', 2, 5), key('g', 0, 7), key('h', 1, 7), key('i', 2, 7)]
  const layout = { ...createDefaultLayout({ name: '' }), keys, tomlRunHints: [
    { keyIds: ['g', 'h', 'i'], direction: 'row' as const, sourceOrder: 0 }, { keyIds: ['a', 'b', 'c'], direction: 'row' as const, sourceOrder: 1 }] }
  expect(reconstructRuns(layout, () => true).keys.map(item => item.id).join('')).toBe('abcdefghixy')
})
it('finds the run that independent keys make once the runs between them are gone', () => {
  const keys = [key('p', 0, 9), key('a', 0), key('b', 1), key('c', 2), key('q', 1, 9), key('d', 0, 4), key('e', 1, 4), key('f', 2, 4), key('r', 2, 9)]
  const result = reconstruct(keys)
  expect(result.runs).toHaveLength(3)
  expect(result.keys.map(item => item.id).join('')).toBe('pqrabcdef')
})
it('requires matching rotation for a newly detected run', () => {
  expect(reconstruct([key('a', 0), { ...key('b', 1), rotation: 30 }, key('c', 2)]).prefixLength).toBe(0)
})
it('fits a rotated run around its first position', () => {
  const keys = [key('a', 0), key('b', 1), key('c', 2)].map(k => ({ ...k, ...rotateKeyAroundPivot(k, { x: 0, y: 0 }, 15) }))
  const result = reconstruct(keys)
  expect(result.runs[0]).toContain('rotation = 15')
  expect(result.runs[0]).toContain('rotation_origin = "start"')
})
it('never adopts a fit whose serialized re-expansion was rejected', () => {
  const layout = { ...createDefaultLayout({ name: '' }), keys: [key('a', 0), key('b', 1), key('c', 2)] }
  expect(reconstructRuns(layout, () => false)).toEqual({ runs: [], keys: layout.keys, prefixLength: 0 })
})
it('respects valid later hints and uses sourceOrder only to resolve overlapping hints', () => {
  const layout = { ...createDefaultLayout({ name: '' }), keys: Array.from({ length: 6 }, (_, i) => key(String(i), i)), tomlRunHints: [
    { keyIds: ['3', '4', '5'], direction: 'row' as const, sourceOrder: 0 },
    { keyIds: ['0', '1', '2', '3', '4', '5'], direction: 'row' as const, sourceOrder: 1 },
  ] }
  const before = structuredClone(layout)
  const result = reconstructRuns(layout, () => true)
  expect(result.runs).toHaveLength(2)
  expect(result.prefixLength).toBe(6)
  expect(layout).toEqual(before)
})
it.each([
  ['missing', 'b', 'c'], ['b', 'a', 'c'], ['a', 'a', 'c'],
])('does not use invalid hint membership/order: %j', (...ids) => {
  const layout = { ...createDefaultLayout({ name: '' }), keys: [key('a', 0), { ...key('b', 1), rotation: 10 }, key('c', 2)],
    tomlRunHints: [{ keyIds: ids, direction: 'row' as TomlRunDirection, sourceOrder: 0 }] }
  expect(reconstructRuns(layout, () => true).prefixLength).toBe(0)
})
it('allows individual rotation offsets only for a valid hint', () => {
  const layout = { ...createDefaultLayout({ name: '' }), keys: [key('a', 0), { ...key('b', 1), rotation: 10 }, key('c', 2)],
    tomlRunHints: [{ keyIds: ['a', 'b', 'c'], direction: 'row' as const, sourceOrder: 0 }] }
  const result = reconstructRuns(layout, () => true)
  expect(result.runs[0]).toContain('rotation_offset = 10')
})
