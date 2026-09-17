import { expect, it } from 'vitest'
import { createDefaultKey } from '../model/defaults'
import { marqueeBounds, marqueeHitKeys } from './marquee'
const key = createDefaultKey({ id: 'a', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
it.each([
  [-1, -1, 2, 2, true], [.9, .9, 2, 2, true], [.2, .2, .4, .4, true],
  [1, 0, 2, 1, true], [1.01, 0, 2, 1, false], [-2, -2, -1, -1, false],
])('crosses axis-aligned Formal rectangle (%s, %s) → (%s, %s)', (x, y, x2, y2, hit) => {
  expect(marqueeHitKeys([key], marqueeBounds({ x, y }, { x: x2, y: y2 }))).toEqual(hit ? ['a'] : [])
})
it('rejects a rotated AABB corner while selecting actual rotated geometry', () => {
  const rotated = { ...key, rotation: 45 }
  expect(marqueeHitKeys([rotated], marqueeBounds({ x: -.7, y: 0 }, { x: -.6, y: .1 }))).toEqual([])
  expect(marqueeHitKeys([rotated], marqueeBounds({ x: -.1, y: .6 }, { x: .1, y: .8 }))).toEqual(['a'])
})
it('includes ISO Secondary while excluding the empty part of its union AABB', () => {
  const iso = createDefaultKey({ id: 'iso', position: { x: 0, y: 0 }, primary: { width: 1.25, height: 2 },
    secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 } })
  expect(marqueeHitKeys([iso], marqueeBounds({ x: -.2, y: .2 }, { x: -.1, y: .3 }))).toEqual(['iso'])
  expect(marqueeHitKeys([iso], marqueeBounds({ x: -.2, y: 1.2 }, { x: -.1, y: 1.3 }))).toEqual([])
  const rotated = { ...iso, rotation: 90 }
  expect(marqueeHitKeys([rotated], marqueeBounds({ x: -.3, y: -.2 }, { x: -.2, y: -.1 }))).toEqual(['iso'])
})
it('uses all four drag directions identically and supports negative coordinates and empty layouts', () => {
  const keys = [key, { ...key, id: 'negative', position: { x: -3, y: -2 } }]
  for (const [start, end] of [
    [{ x: -4, y: -3 }, { x: 2, y: 2 }], [{ x: 2, y: 2 }, { x: -4, y: -3 }],
    [{ x: 2, y: -3 }, { x: -4, y: 2 }], [{ x: -4, y: 2 }, { x: 2, y: -3 }],
  ]) {
    const bounds = marqueeBounds(start, end)
    expect(marqueeHitKeys(keys, bounds)).toEqual(['a', 'negative'])
    expect(marqueeHitKeys([], bounds)).toEqual([])
  }
})
