import type { DocumentOperation } from '../../../core/editor/documentTransaction'
import { selectKeys } from '../../../core/editor/selectionState'
import type { SelectionState } from '../../../core/editor/selectionState'
import { createDefaultGroup, createDefaultTag } from '../../../core/model/defaults'
import { nextEntityId } from '../../../core/model/id'
import type { KeyboardLayout } from '../../../core/model/layout'

export type EntityKind = 'group' | 'tag'
export type EntityFocus = { readonly kind: EntityKind; readonly id: string } | undefined
export type TagMembershipState = 'checked' | 'mixed' | 'unchecked'

export interface CreateEntityValues {
  readonly name: string
  readonly color: string
}

function operation(affectedKeyIds: readonly string[] | 'all', update: DocumentOperation['update']): DocumentOperation {
  return { affectedKeyIds, update }
}

export function defaultEntityName(id: string, kind: EntityKind): string {
  const suffix = id.slice(kind.length + 1)
  return `${kind === 'group' ? 'Group' : 'Tag'} ${suffix}`
}

export function nextGroupDraft(layout: KeyboardLayout, reservedId?: string): { readonly id: string; readonly values: CreateEntityValues } {
  const id = reservedId ?? nextEntityId(layout.groups.map(group => group.id), 'group')
  const group = createDefaultGroup(id, defaultEntityName(id, 'group'))
  return { id, values: { name: group.name, color: group.color } }
}

export function nextTagDraft(layout: KeyboardLayout): { readonly id: string; readonly values: CreateEntityValues } {
  const id = nextEntityId(layout.tags.map(tag => tag.id), 'tag')
  const tag = createDefaultTag(id, defaultEntityName(id, 'tag'))
  return { id, values: { name: tag.name, color: tag.color } }
}

export function createGroup(values: CreateEntityValues, selectedKeyIds: readonly string[] = [], reservedId?: string): DocumentOperation {
  return operation(selectedKeyIds, layout => {
    const id = reservedId ?? nextEntityId(layout.groups.map(group => group.id), 'group')
    const group = { ...createDefaultGroup(id, values.name), color: values.color }
    const selected = new Set(selectedKeyIds)
    return { ...layout, groups: [...layout.groups, group], keys: layout.keys.map(key => selected.has(key.id)
      ? { ...key, groupId: id } : key) }
  })
}

export function createTag(values: CreateEntityValues): DocumentOperation {
  return operation([], layout => {
    const id = nextEntityId(layout.tags.map(tag => tag.id), 'tag')
    return { ...layout, tags: [...layout.tags, { ...createDefaultTag(id, values.name), color: values.color }] }
  })
}

export function setEntityName(kind: EntityKind, id: string, name: string): DocumentOperation {
  return operation([], layout => kind === 'group'
    ? { ...layout, groups: layout.groups.map(group => group.id === id ? { ...group, name } : group) }
    : { ...layout, tags: layout.tags.map(tag => tag.id === id ? { ...tag, name } : tag) })
}

export function setEntityColor(kind: EntityKind, id: string, color: string): DocumentOperation {
  return operation([], layout => kind === 'group'
    ? { ...layout, groups: layout.groups.map(group => group.id === id ? { ...group, color } : group) }
    : { ...layout, tags: layout.tags.map(tag => tag.id === id ? { ...tag, color } : tag) })
}

export function assignGroup(selectedKeyIds: readonly string[], groupId: string | undefined): DocumentOperation {
  return operation(selectedKeyIds, layout => {
    const selected = new Set(selectedKeyIds)
    return { ...layout, keys: layout.keys.map(key => {
      if (!selected.has(key.id)) return key
      if (groupId === undefined) {
        const next = { ...key }
        delete next.groupId
        return next
      }
      return { ...key, groupId }
    }) }
  })
}

export function tagMembershipState(layout: KeyboardLayout, selectedKeyIds: readonly string[], tagId: string): TagMembershipState {
  const selected = new Set(selectedKeyIds)
  const keys = layout.keys.filter(key => selected.has(key.id))
  const count = keys.filter(key => key.tagIds.includes(tagId)).length
  return count === 0 ? 'unchecked' : count === keys.length ? 'checked' : 'mixed'
}

export function setTagMembership(selectedKeyIds: readonly string[], tagId: string, present: boolean): DocumentOperation {
  return operation(selectedKeyIds, layout => {
    const selected = new Set(selectedKeyIds)
    return { ...layout, keys: layout.keys.map(key => {
      if (!selected.has(key.id)) return key
      if (!present) return { ...key, tagIds: key.tagIds.filter(id => id !== tagId) }
      return key.tagIds.includes(tagId) ? key : { ...key, tagIds: [...key.tagIds, tagId] }
    }) }
  })
}

export function deleteGroup(groupId: string, deleteMemberKeys: boolean): DocumentOperation {
  return operation('all', layout => {
    const memberIds = layout.keys.filter(key => key.groupId === groupId).map(key => key.id)
    const members = new Set(memberIds)
    const keys = deleteMemberKeys ? layout.keys.filter(key => !members.has(key.id)) : layout.keys.map(key => {
      if (key.groupId !== groupId) return key
      const next = { ...key }
      delete next.groupId
      return next
    })
    return { ...layout, groups: layout.groups.filter(group => group.id !== groupId), keys }
  })
}

export function deleteTag(tagId: string): DocumentOperation {
  return operation('all', layout => ({ ...layout, tags: layout.tags.filter(tag => tag.id !== tagId),
    keys: layout.keys.map(key => ({ ...key, tagIds: key.tagIds.filter(id => id !== tagId) })) }))
}

export function memberKeyIds(layout: KeyboardLayout, focus: Exclude<EntityFocus, undefined>): string[] {
  return layout.keys.filter(key => focus.kind === 'group' ? key.groupId === focus.id : key.tagIds.includes(focus.id))
    .map(key => key.id)
}

export function selectEntityMembers(layout: KeyboardLayout, focus: Exclude<EntityFocus, undefined>): SelectionState {
  return selectKeys(layout.keys, memberKeyIds(layout, focus))
}

export function reconcileEntityFocus(layout: KeyboardLayout, focus: EntityFocus): EntityFocus {
  if (focus === undefined) return undefined
  const exists = focus.kind === 'group'
    ? layout.groups.some(group => group.id === focus.id)
    : layout.tags.some(tag => tag.id === focus.id)
  return exists ? focus : undefined
}
