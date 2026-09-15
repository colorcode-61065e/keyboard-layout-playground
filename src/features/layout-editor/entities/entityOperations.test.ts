import { describe, expect, it } from 'vitest'
import { commitDocument } from '../../../core/editor/documentTransaction'
import { createHistory } from '../../../core/editor/history'
import { reconcileSelection } from '../../../core/editor/selectionState'
import { createDefaultGroup, createDefaultKey, createDefaultLayout, createDefaultTag } from '../../../core/model/defaults'
import { exportToml } from '../../../core/io/toml/export'
import { importToml } from '../../../core/io/toml/import'
import { exportKle } from '../../../core/io/kle/export'
import { importKle } from '../../../core/io/kle/import'
import { redoGeometry, undoGeometry } from '../move/document'
import { assignGroup, createGroup, createTag, deleteGroup, deleteTag, memberKeyIds, nextGroupDraft,
  nextTagDraft, reconcileEntityFocus, selectEntityMembers, setEntityColor, setEntityName, setTagMembership,
  tagMembershipState } from './entityOperations'

function fixture() {
  const layout = createDefaultLayout({ name: 'Entities' })
  layout.groups = [createDefaultGroup('group-2', 'Same'), createDefaultGroup('group-7', 'Same')]
  layout.tags = [createDefaultTag('tag-3', 'Alpha'), createDefaultTag('tag-9', 'Empty')]
  layout.keys = [0, 1, 2].map(index => createDefaultKey({ id: `key-${index + 1}`,
    position: { x: index, y: 0 }, primary: { width: 1, height: 1 } }))
  layout.keys[0].groupId = 'group-2'
  layout.keys[1].groupId = 'group-2'
  layout.keys[2].groupId = 'missing-group'
  layout.keys[0].tagIds = ['tag-3', 'tag-3', 'missing-tag']
  layout.keys[1].tagIds = []
  layout.keys[2].tagIds = ['tag-3']
  layout.kleRoundTrip = { originalRows: [['A', 'B', 'C']] }
  layout.keys.forEach((key, index) => { key.kleRoundTrip = { originalPosition: { x: index, y: 0 } } })
  layout.tomlRunHints = [{ keyIds: layout.keys.map(key => key.id), direction: 'row', sourceOrder: 0 }]
  return layout
}

function apply(layout: ReturnType<typeof fixture>, operation: ReturnType<typeof createGroup>) {
  return commitDocument(layout, createHistory(), operation)
}

describe('Group / Tag entity operations', () => {
  it('uses allocator/factory defaults, appends empty Entities, and creates one History entry', () => {
    const layout = fixture()
    expect(nextGroupDraft(layout)).toEqual({ id: 'group-8', values: { name: 'Group 8', color: '#C9B5DD' } })
    expect(nextTagDraft(layout)).toEqual({ id: 'tag-10', values: { name: 'Tag 10', color: '#FFFFFF' } })
    const group = apply(layout, createGroup(nextGroupDraft(layout).values))
    expect(group.layout.groups.at(-1)).toEqual({ id: 'group-8', name: 'Group 8', color: '#C9B5DD' })
    expect(group.layout.keys.every(key => key.groupId !== 'group-8')).toBe(true)
    expect(group.history.past).toHaveLength(1)
    const tag = commitDocument(group.layout, group.history, createTag(nextTagDraft(group.layout).values))
    expect(tag.layout.tags.at(-1)).toEqual({ id: 'tag-10', name: 'Tag 10', color: '#FFFFFF' })
    expect(tag.history.past).toHaveLength(2)
  })

  it('creates and assigns Group selected for one or many Keys, replacing membership but retaining old Groups', () => {
    for (const ids of [['key-3'], ['key-1', 'key-2', 'key-3']]) {
      const layout = fixture()
      const result = apply(layout, createGroup({ name: '', color: '#C9B5DD' }, ids))
      expect(result.layout.groups.at(-1)?.name).toBe('')
      expect(result.layout.groups).toHaveLength(3)
      expect(result.layout.keys.filter(key => ids.includes(key.id)).every(key => key.groupId === 'group-8')).toBe(true)
      expect(result.history.past).toHaveLength(1)
      expect(undoGeometry(result.layout, result.history).layout).toEqual(layout)
      expect(redoGeometry(undoGeometry(result.layout, result.history).layout,
        undoGeometry(result.layout, result.history).history).layout).toEqual(result.layout)
    }
  })

  it('supports single/multi Group assignment, None, mixed state preservation and no-op', () => {
    const layout = fixture()
    const assigned = apply(layout, assignGroup(['key-1', 'key-2', 'key-3'], 'group-7'))
    expect(assigned.layout.keys.map(key => key.groupId)).toEqual(['group-7', 'group-7', 'group-7'])
    expect(assigned.layout.groups).toEqual(layout.groups)
    const noop = commitDocument(layout, createHistory(), assignGroup(['key-1', 'key-2'], 'group-2'))
    expect(noop.status).toBe('noop')
    const none = apply(layout, assignGroup(['key-1', 'key-3'], undefined))
    expect(none.layout.keys.map(key => key.groupId)).toEqual([undefined, 'group-2', undefined])
    expect(layout.keys[2].groupId).toBe('missing-group')
  })

  it('computes tri-state and adds at the end without sorting or increasing duplicates', () => {
    const layout = fixture()
    expect(tagMembershipState(layout, ['key-1', 'key-2'], 'tag-3')).toBe('mixed')
    expect(tagMembershipState(layout, ['key-1', 'key-3'], 'tag-3')).toBe('checked')
    expect(tagMembershipState(layout, ['key-1', 'key-2'], 'tag-9')).toBe('unchecked')
    const added = apply(layout, setTagMembership(['key-1', 'key-2'], 'tag-3', true))
    expect(added.layout.keys[0].tagIds).toEqual(['tag-3', 'tag-3', 'missing-tag'])
    expect(added.layout.keys[1].tagIds).toEqual(['tag-3'])
    const removed = apply(layout, setTagMembership(['key-1'], 'tag-3', false))
    expect(removed.layout.keys[0].tagIds).toEqual(['missing-tag'])
  })

  it('preserves dangling references until an explicit membership operation removes them', () => {
    const layout = fixture()
    const renamed = apply(layout, setEntityName('group', 'group-2', ' Left '))
    expect(renamed.layout.keys[2].groupId).toBe('missing-group')
    expect(renamed.layout.keys[0].tagIds).toEqual(layout.keys[0].tagIds)
    const removed = apply(layout, setTagMembership(['key-1'], 'missing-tag', false))
    expect(removed.layout.keys[0].tagIds).toEqual(['tag-3', 'tag-3'])
  })

  it('keeps duplicate/empty/whitespace names and raw valid/custom/invalid colors', () => {
    let result = apply(fixture(), setEntityName('tag', 'tag-9', ''))
    result = commitDocument(result.layout, result.history, setEntityName('group', 'group-2', ' Left '))
    result = commitDocument(result.layout, result.history, setEntityColor('group', 'group-2', '#123456'))
    result = commitDocument(result.layout, result.history, setEntityColor('tag', 'tag-3', 'invalid'))
    expect(result.layout.groups[0]).toMatchObject({ name: ' Left ', color: '#123456' })
    expect(result.layout.tags[1].name).toBe('')
    expect(result.layout.tags[0].color).toBe('invalid')
    expect(result.issues).toContainEqual(expect.objectContaining({ code: 'color.non_canonical', entityId: 'tag-3' }))
  })

  it('deletes Group only with memberships, or Group plus Keys, atomically', () => {
    const layout = fixture()
    const only = apply(layout, deleteGroup('group-2', false))
    expect(only.layout.groups.map(group => group.id)).toEqual(['group-7'])
    expect(only.layout.keys.map(key => key.groupId)).toEqual([undefined, undefined, 'missing-group'])
    expect(undoGeometry(only.layout, only.history).layout).toEqual(layout)
    const withKeys = apply(layout, deleteGroup('group-2', true))
    expect(withKeys.layout.keys.map(key => key.id)).toEqual(['key-3'])
    expect(withKeys.layout.tags).toEqual(layout.tags)
    expect(reconcileSelection(withKeys.layout.keys,
      { selectedKeyIds: ['key-1', 'key-3'], activeKeyId: 'key-1' })).toEqual({ selectedKeyIds: ['key-3'], activeKeyId: 'key-3' })
    expect(undoGeometry(withKeys.layout, withKeys.history).layout).toEqual(layout)
  })

  it('deletes Tag and every duplicate occurrence without deleting Keys', () => {
    const layout = fixture()
    const result = apply(layout, deleteTag('tag-3'))
    expect(result.layout.tags.map(tag => tag.id)).toEqual(['tag-9'])
    expect(result.layout.keys).toHaveLength(layout.keys.length)
    expect(result.layout.keys.map(key => key.tagIds)).toEqual([['missing-tag'], [], []])
    expect(undoGeometry(result.layout, result.history).layout).toEqual(layout)
  })

  it('selects members in model order without History and reconciles deleted focus', () => {
    const layout = fixture()
    expect(memberKeyIds(layout, { kind: 'tag', id: 'tag-3' })).toEqual(['key-1', 'key-3'])
    expect(selectEntityMembers(layout, { kind: 'group', id: 'group-2' }))
      .toEqual({ selectedKeyIds: ['key-1', 'key-2'], activeKeyId: 'key-1' })
    expect(reconcileEntityFocus(layout, { kind: 'tag', id: 'missing' })).toBeUndefined()
    expect(reconcileEntityFocus(layout, { kind: 'group', id: 'group-2' })).toEqual({ kind: 'group', id: 'group-2' })
  })

  it('preserves KLE metadata and revalidates TOML Hints on membership changes', () => {
    const layout = fixture()
    const result = apply(layout, assignGroup(['key-2'], 'group-7'))
    expect(result.layout.kleRoundTrip).toEqual(layout.kleRoundTrip)
    expect(result.layout.keys.map(key => key.kleRoundTrip)).toEqual(layout.keys.map(key => key.kleRoundTrip))
    expect(result.layout.tomlRunHints).toEqual(layout.tomlRunHints)
  })

  it('preserves edited Entities and memberships through canonical TOML Export/Import', () => {
    const layout = createDefaultLayout({ name: 'TOML entities' })
    layout.keys = [createDefaultKey({ id: 'key-1', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })]
    let result = commitDocument(layout, createHistory(), createGroup({ name: ' Left ', color: '#123456' }, ['key-1']))
    result = commitDocument(result.layout, result.history, createTag({ name: '', color: '#ABCDEF' }))
    result = commitDocument(result.layout, result.history, setTagMembership(['key-1'], 'tag-1', true))
    const exported = exportToml(result.layout)
    expect(exported.ok).toBe(true)
    if (!exported.ok) throw new Error('Expected TOML export')
    const imported = importToml(exported.text)
    expect(imported.ok).toBe(true)
    if (!imported.ok) throw new Error('Expected TOML import')
    expect(imported.layout.groups).toEqual(result.layout.groups)
    expect(imported.layout.tags).toEqual(result.layout.tags)
    expect(imported.layout.keys[0]).toMatchObject({ groupId: 'group-1', tagIds: ['tag-1'] })
  })

  it('keeps KLE originalRows in the document while retaining the Group/Tag loss Warning contract', () => {
    const imported = importKle(JSON.stringify([['A', 'B']]))
    expect(imported.ok).toBe(true)
    if (!imported.ok) throw new Error('Expected KLE import')
    const source = imported.layout.kleRoundTrip?.originalRows
    const result = commitDocument(imported.layout, createHistory(), createGroup({ name: 'Group', color: '#C9B5DD' },
      [imported.layout.keys[0].id]))
    expect(result.layout.kleRoundTrip?.originalRows).toEqual(source)
    const exported = exportKle(result.layout)
    expect(exported.issues).toContainEqual(expect.objectContaining({ severity: 'warning', code: 'kle.export.groups_loss' }))
  })
})
