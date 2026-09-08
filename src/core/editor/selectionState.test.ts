import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { addSelectedKey, reconcileSelection, removeSelectedKey, selectKey, selectKeys } from './selectionState'
import type { SelectionState } from './selectionState'

const keys = [{ id: 'b' }, { id: 'a' }, { id: 'c' }]

describe('Selection and Active Key (§2.2)', () => {
  it('has no Active Key for an empty selection', () => {
    expect(selectKeys(keys, [])).toEqual({ selectedKeyIds: [] })
    expect(reconcileSelection([], { selectedKeyIds: ['a'], activeKeyId: 'a' })).toEqual({ selectedKeyIds: [] })
  })
  it('selects a key directly and makes each directly added key active', () => {
    const single = selectKey(keys, 'c')
    expect(single).toEqual({ selectedKeyIds: ['c'], activeKeyId: 'c' })
    const added = addSelectedKey(keys, single, 'b')
    expect(added).toEqual({ selectedKeyIds: ['b', 'c'], activeKeyId: 'b' })
    expect(addSelectedKey(keys, added, 'c')).toEqual({ selectedKeyIds: ['b', 'c'], activeKeyId: 'c' })
  })
  it.each(['range', 'group'])('%s selects in model order, filtering unknowns and duplicates', () => {
    expect(selectKeys(keys, ['c', 'a', 'a', 'unknown', 'b'])).toEqual({ selectedKeyIds: ['b', 'a', 'c'], activeKeyId: 'b' })
  })
  it('preserves Active when removing another key, falls back when removing Active, and clears the last', () => {
    let selection = addSelectedKey(keys, selectKeys(keys, ['a', 'b', 'c']), 'c')
    selection = removeSelectedKey(keys, selection, 'a')
    expect(selection).toEqual({ selectedKeyIds: ['b', 'c'], activeKeyId: 'c' })
    selection = removeSelectedKey(keys, selection, 'c')
    expect(selection).toEqual({ selectedKeyIds: ['b'], activeKeyId: 'b' })
    expect(removeSelectedKey(keys, selection, 'b')).toEqual({ selectedKeyIds: [] })
  })
  it('reconciles deletion and an invalid active ID deterministically', () => {
    const selection = { selectedKeyIds: ['c', 'a', 'b', 'a'], activeKeyId: 'a' }
    expect(reconcileSelection([keys[0], keys[2]], selection)).toEqual({ selectedKeyIds: ['b', 'c'], activeKeyId: 'b' })
    expect(reconcileSelection(keys, { ...selection, activeKeyId: 'missing' }).activeKeyId).toBe('b')
    expect(removeSelectedKey(keys, selection, 'missing').activeKeyId).toBe('a')
  })
  it('rejects unknown direct selection/add inputs', () => {
    expect(() => selectKey(keys, 'missing')).toThrow(RangeError)
    expect(() => addSelectedKey(keys, selectKeys(keys, []), 'missing')).toThrow(RangeError)
  })
  it('does not mutate frozen model order, IDs or selection', () => {
    const model = Object.freeze(keys.map(key => Object.freeze({ ...key })))
    const selection = Object.freeze({ selectedKeyIds: Object.freeze(['c', 'b']), activeKeyId: 'c' })
    const before = structuredClone(selection)
    addSelectedKey(model, selection, 'a')
    removeSelectedKey(model, selection, 'b')
    reconcileSelection(model, selection)
    selectKeys(model, selection.selectedKeyIds)
    expect(selection).toEqual(before)
  })
  it('maintains membership and deterministic model order across arbitrary operations (fast-check)', () => {
    fc.assert(fc.property(fc.array(fc.record({ operation: fc.integer({ min: 0, max: 3 }), id: fc.constantFrom('a', 'b', 'c') }), { maxLength: 100 }), operations => {
      let state: SelectionState = selectKeys(keys, [])
      for (const { operation, id } of operations) {
        if (operation === 0) state = selectKey(keys, id)
        else if (operation === 1) state = addSelectedKey(keys, state, id)
        else if (operation === 2) state = removeSelectedKey(keys, state, id)
        else state = reconcileSelection(keys.filter(key => key.id !== id), state)
        expect(state.selectedKeyIds).toEqual(keys.filter(key => state.selectedKeyIds.includes(key.id)).map(key => key.id))
        if (state.selectedKeyIds.length === 0) expect(state.activeKeyId).toBeUndefined()
        else expect(state.selectedKeyIds).toContain(state.activeKeyId)
      }
    }), { seed: 20260909, numRuns: 300 })
  })
})
