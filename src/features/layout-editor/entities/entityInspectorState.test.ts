import { describe, expect, it } from 'vitest'
import { createDefaultGroup, createDefaultTag } from '../../../core/model/defaults'
import type { ValidationIssue } from '../../../core/validation/layout'
import { entityDetailView, entityFocusFromView, entityListView, entityWarnings, filterEntities,
  reconcileEntitiesView } from './entityInspectorState'

describe('Entities Inspector editor-only state', () => {
  const groups = [createDefaultGroup('group-thumb', 'Thumb Cluster'), createDefaultGroup('group-2', 'Second')]
  const tags = [createDefaultTag('tag-alpha', 'Alpha'), createDefaultTag('tag-2', 'Home Row')]

  it('navigates Overview → List → Detail and derives focus from Detail only', () => {
    const before = structuredClone({ groups, tags })
    expect(entityListView('group')).toEqual({ type: 'groups-list' })
    expect(entityListView('tag')).toEqual({ type: 'tags-list' })
    const detail = entityDetailView({ kind: 'group', id: 'group-thumb' })
    expect(detail).toEqual({ type: 'group-detail', groupId: 'group-thumb' })
    expect(entityFocusFromView(detail)).toEqual({ kind: 'group', id: 'group-thumb' })
    expect(entityFocusFromView({ type: 'overview' })).toBeUndefined()
    expect({ groups, tags }).toEqual(before)
  })

  it('searches name and id case-insensitively while retaining source order', () => {
    expect(filterEntities(groups, 'THUMB')).toEqual([groups[0]])
    expect(filterEntities(groups, 'GROUP-2')).toEqual([groups[1]])
    expect(filterEntities(groups, '')).toEqual(groups)
    expect(filterEntities([groups[1], groups[0]], 'group')).toEqual([groups[1], groups[0]])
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

  it('returns a deleted Detail to its matching List without touching surviving Detail', () => {
    expect(reconcileEntitiesView({ type: 'group-detail', groupId: 'missing' }, groups, tags)).toEqual({ type: 'groups-list' })
    expect(reconcileEntitiesView({ type: 'tag-detail', tagId: 'missing' }, groups, tags)).toEqual({ type: 'tags-list' })
    expect(reconcileEntitiesView({ type: 'group-detail', groupId: 'group-thumb' }, groups, tags))
      .toEqual({ type: 'group-detail', groupId: 'group-thumb' })
  })
})
