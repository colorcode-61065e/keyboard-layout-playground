import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { nextEntityId } from './id'

describe.each(['key', 'group', 'tag'] as const)('normal editing ID allocation: %s', kind => {
  it.each([[[], 1], [[1], 2], [[1, 2, 5], 6]] as const)('uses the maximum suffix in %j plus one', (numbers, expected) => {
    expect(nextEntityId(numbers.map(n => `${kind}-${n}`), kind)).toBe(`${kind}-${expected}`)
  })
  it('ignores arbitrary and noncanonical IDs, other namespaces, and does not mutate inputs', () => {
    const ids = Object.freeze([`${kind}-5`, 'esc', 'left-thumb', `${kind}-999-extra`, `${kind}-0999`, `${kind}-0`, `${kind}--1`, `${kind}-1.5`, `${kind}-999\n`, 'other-999'])
    expect(nextEntityId(ids, kind)).toBe(`${kind}-6`)
  })
  it('handles suffixes beyond Number safe integer precision exactly', () => {
    expect(nextEntityId([`${kind}-9007199254740993`], kind)).toBe(`${kind}-9007199254740994`)
  })
  it('never collides with an existing standard ID (fast-check)', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 1, max: 1000000 }), { maxLength: 100 }), numbers => {
      const ids = numbers.map(n => `${kind}-${n}`)
      const next = nextEntityId(ids, kind)
      expect(ids).not.toContain(next)
      expect(next).toBe(`${kind}-${Math.max(0, ...numbers) + 1}`)
    }), { seed: 20260909, numRuns: 500 })
  })
})
