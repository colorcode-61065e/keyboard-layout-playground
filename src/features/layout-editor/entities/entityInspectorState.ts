import type { KeyGroup, KeyTag } from '../../../core/model/layout'
import type { ValidationIssue } from '../../../core/validation/layout'
import type { EntityFocus, EntityKind } from './entityOperations'

export type EntitiesInspectorView =
  | { readonly type: 'overview' }
  | { readonly type: 'groups-list' }
  | { readonly type: 'tags-list' }
  | { readonly type: 'group-detail'; readonly groupId: string }
  | { readonly type: 'tag-detail'; readonly tagId: string }
  | { readonly type: 'group-create'; readonly selected: boolean }
  | { readonly type: 'tag-create' }

export const entityListView = (kind: EntityKind): EntitiesInspectorView => ({
  type: kind === 'group' ? 'groups-list' : 'tags-list',
})

export const entityDetailView = (focus: Exclude<EntityFocus, undefined>): EntitiesInspectorView => focus.kind === 'group'
  ? { type: 'group-detail', groupId: focus.id }
  : { type: 'tag-detail', tagId: focus.id }

export function entityFocusFromView(view: EntitiesInspectorView): EntityFocus {
  if (view.type === 'group-detail') return { kind: 'group', id: view.groupId }
  if (view.type === 'tag-detail') return { kind: 'tag', id: view.tagId }
  return undefined
}

export function filterEntities<T extends KeyGroup | KeyTag>(entities: readonly T[], query: string): T[] {
  const needle = query.trim().toLocaleLowerCase()
  if (needle === '') return [...entities]
  return entities.filter(entity => entity.name.toLocaleLowerCase().includes(needle)
    || entity.id.toLocaleLowerCase().includes(needle))
}

export function entityWarnings(issues: readonly ValidationIssue[], kind: EntityKind, id?: string): ValidationIssue[] {
  const prefix = kind === 'group' ? 'groups[' : 'tags['
  return issues.filter(issue => issue.severity === 'warning' && issue.path.startsWith(prefix)
    && (id === undefined || issue.entityId === id))
}

export function reconcileEntitiesView(view: EntitiesInspectorView,
  groups: readonly KeyGroup[], tags: readonly KeyTag[]): EntitiesInspectorView {
  if (view.type === 'group-detail' && !groups.some(group => group.id === view.groupId)) return { type: 'groups-list' }
  if (view.type === 'tag-detail' && !tags.some(tag => tag.id === view.tagId)) return { type: 'tags-list' }
  return view
}
