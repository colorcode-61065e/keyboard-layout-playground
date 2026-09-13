import { expect, it } from 'vitest'
import { createDefaultKey } from '../model/defaults'
import { computeKeyVisual } from './keyVisual'
import { DEFAULT_RENDER_TOKENS } from './tokens'

function freeze<T>(value: T): T {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value) }
  return value
}
it('removes the Standard top-outline token while preserving the base outline token', () => {
  expect(DEFAULT_RENDER_TOKENS.baseOutline).toEqual({ width: .015, color: '#000000', opacity: .28 })
  expect('topOutline' in DEFAULT_RENDER_TOKENS).toBe(false)
})
it('omits topOutline from the Pure Standard visual without changing input or geometry', () => {
  const key = freeze(createDefaultKey({ id: 'k', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } }))
  const input = structuredClone(key)
  const original = freeze(computeKeyVisual(key))
  const tokens = freeze({ ...structuredClone(DEFAULT_RENDER_TOKENS), baseOutline: { width: .025, color: '#123456', opacity: .6 } })
  const visual = computeKeyVisual(key, tokens)
  if (visual.body.kind !== 'standard' || original.body.kind !== 'standard') throw new Error()
  expect('topOutline' in visual.body).toBe(false)
  expect(visual.body.baseOutline).toEqual(tokens.baseOutline)
  expect(visual.body.baseOutline).not.toBe(tokens.baseOutline)
  expect({ ...visual.body, baseOutline: original.body.baseOutline }).toEqual(original.body)
  expect(visual.legends).toEqual(original.legends)
  expect(key).toEqual(input)
})
it('resolves the JEWEL outer outline from the shared base-outline token without changing its content geometry', () => {
  const key = createDefaultKey({ id: 'j', profile: 'JEWEL', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
  const original = computeKeyVisual(key).body
  const body = computeKeyVisual(key, { ...DEFAULT_RENDER_TOKENS,
    baseOutline: { width: .1, color: '#FF0000', opacity: 1 } }).body
  if (original.kind !== 'jewel' || body.kind !== 'jewel') throw new Error()
  expect(body.outerOutline).toEqual({ shape: body.outer, width: .1, color: '#FF0000', opacity: 1 })
  expect(body.outerOutline!.shape).toBe(body.outer)
  expect({ ...body, outerOutline: original.outerOutline }).toEqual(original)
  expect(body.rim).toEqual(original.rim)
  expect(body.stone).toEqual(original.stone)
})
