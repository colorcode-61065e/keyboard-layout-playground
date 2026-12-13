import { describe, expect, it } from 'vitest'
import { createDefaultGroup, createDefaultTag } from '../../../core/model/defaults'
import type { ValidationIssue } from '../../../core/validation/layout'
import { entityWarnings, filterEntities, INITIAL_ENTITIES_STATE, openEntity, reconcileEntitiesState,
  visibleEntities } from './entityInspectorState'

describe('Entities Inspector editor-only state', () => {
  const groups = [createDefaultGroup('group-thumb', 'Thumb Cluster'), createDefaultGroup('group-2', 'Second')]
  const tags = [createDefaultTag('tag-alpha', 'Alpha'), createDefaultTag('tag-2', 'Home Row')]

  it('opens an entity in place: its section, its item, and a request to bring it into view', () => {
    const before = structuredClone({ groups, tags })
    const opened = openEntity(INITIAL_ENTITIES_STATE, { kind: 'group', id: 'group-thumb' })
    expect(opened).toEqual({ section: 'group', group: { type: 'item', id: 'group-thumb' }, tag: undefined, reveal: 1 })
    // The other list keeps what it had open.
    const tag = openEntity({ ...opened, tag: { type: 'item', id: 'tag-2' } }, { kind: 'tag', id: 'tag-alpha' })
    expect(tag.group).toEqual({ type: 'item', id: 'group-thumb' })
    expect(tag.tag).toEqual({ type: 'item', id: 'tag-alpha' })
    expect({ groups, tags }).toEqual(before)
  })

  it('searches name and id case-insensitively while retaining source order', () => {
    expect(filterEntities(groups, 'THUMB')).toEqual([groups[0]])
    expect(filterEntities(groups, 'GROUP-2')).toEqual([groups[1]])
    expect(filterEntities(groups, '')).toEqual(groups)
    expect(filterEntities([groups[1], groups[0]], 'group')).toEqual([groups[1], groups[0]])
  })

  it('keeps the open item in a search it no longer matches, marked as outside it', () => {
    expect(visibleEntities(groups, 'second', 'group-thumb')).toEqual([
      { entity: groups[0], outside: true }, { entity: groups[1], outside: false }])
    expect(visibleEntities(groups, 'second', undefined)).toEqual([{ entity: groups[1], outside: false }])
  })

  it('aggregates existing semantic warnings without adding validation', () => {
    const issues: ValidationIssue[] = [
      { severity: 'warning', code: 'color.non_canonical', path: 'groups[0].color', entityId: 'group-thumb', message: 'bad' },
      { severity: 'warning', code: 'color.non_canonical', path: 'tags[0].color', entityId: 'tag-alpha', message: 'bad' },
      { severity: 'warning', code: 'reference.missing_group', path: 'keys[0].groupId', entityId: 'key-1', message: 'missing' },
    ]
    expect(entityWarnings(issues, 'group')).toHaveLength(1)
    expect(entityWarnings(issues, 'tag', 'tag-alpha')).toHaveLength(1)
  })

  it('closes an open item that was deleted, keeping the section and a surviving item open', () => {
    const state = { ...INITIAL_ENTITIES_STATE, section: 'group' as const, group: { type: 'item' as const, id: 'missing' }, tag: { type: 'item' as const, id: 'tag-2' } }
    expect(reconcileEntitiesState(state, groups, tags)).toEqual({ ...state, group: undefined })
    const surviving = { ...state, group: { type: 'item' as const, id: 'group-thumb' } }
    expect(reconcileEntitiesState(surviving, groups, tags)).toBe(surviving)
  })
})
