import { describe, expect, it } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { selectKeys } from '../../../core/editor/selectionState'
import { applySelectionTarget } from './selectionCommands'

function fixture() {
  const layout = createDefaultLayout({ name: 'Selection' })
  layout.keys = ['a', 'b', 'c', 'd'].map((id, index) => {
    const key = createDefaultKey({ id, position: { x: index, y: 0 }, primary: { width: 1, height: 1 } })
    if (id === 'b' || id === 'c') key.groupId = 'group-1'
    return key
  })
  layout.groups = [{ id: 'group-1', name: 'Group', color: '#6655AA' }, { id: 'empty', name: 'Empty', color: '#555555' }]
  return layout
}
describe('Selection target adapter', () => {
  it('normal Key click selects only that Key, including from a multi-selection', () => {
    const layout = fixture()
    const current = selectKeys(layout.keys, ['a', 'b', 'c'])
    expect(applySelectionTarget(layout, current, { type: 'key', keyId: 'c' }, false))
      .toEqual({ selectedKeyIds: ['c'], activeKeyId: 'c' })
  })
  it('Shift adds directly and makes the last direct Key active', () => {
    const layout = fixture()
    expect(applySelectionTarget(layout, selectKeys(layout.keys, ['a']), { type: 'key', keyId: 'c' }, true))
      .toEqual({ selectedKeyIds: ['a', 'c'], activeKeyId: 'c' })
  })
  it('Shift removes and falls back in model order when removing Active', () => {
    const layout = fixture()
    const current = { selectedKeyIds: ['a', 'b', 'c'], activeKeyId: 'c' }
    expect(applySelectionTarget(layout, current, { type: 'key', keyId: 'c' }, true))
      .toEqual({ selectedKeyIds: ['a', 'b'], activeKeyId: 'a' })
  })
  it('background clears normally and is a referential no-op with Shift', () => {
    const layout = fixture(), current = selectKeys(layout.keys, ['a', 'c'])
    expect(applySelectionTarget(layout, current, { type: 'background' }, false)).toEqual({ selectedKeyIds: [] })
    expect(applySelectionTarget(layout, current, { type: 'background' }, true)).toBe(current)
  })
  it('Group click selects members and first model-order member is Active', () => {
    const layout = fixture()
    expect(applySelectionTarget(layout, selectKeys(layout.keys, ['d']), { type: 'group', groupId: 'group-1' }, false))
      .toEqual({ selectedKeyIds: ['b', 'c'], activeKeyId: 'b' })
  })
  it('Shift Group click unions through bulk runtime ordering', () => {
    const layout = fixture()
    expect(applySelectionTarget(layout, selectKeys(layout.keys, ['d']), { type: 'group', groupId: 'group-1' }, true))
      .toEqual({ selectedKeyIds: ['b', 'c', 'd'], activeKeyId: 'b' })
  })
  it('Shift Group click toggles every member off when the whole Group is selected', () => {
    const layout = fixture()
    expect(applySelectionTarget(layout, selectKeys(layout.keys, ['a', 'b', 'c']),
      { type: 'group', groupId: 'group-1' }, true))
      .toEqual({ selectedKeyIds: ['a'], activeKeyId: 'a' })
  })
  it('an empty Group is a no-op and a Key in a Group still selects only itself', () => {
    const layout = fixture(), current = selectKeys(layout.keys, ['a'])
    expect(applySelectionTarget(layout, current, { type: 'group', groupId: 'empty' }, false)).toBe(current)
    expect(applySelectionTarget(layout, current, { type: 'key', keyId: 'b' }, false))
      .toEqual({ selectedKeyIds: ['b'], activeKeyId: 'b' })
  })
})
