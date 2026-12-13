import type { KeyGroup, KeyTag } from '../../../core/model/layout'
import type { ValidationIssue } from '../../../core/validation/layout'
import type { EntityFocus, EntityKind } from './entityOperations'

/** What is open inside one list: an item, the create card at its top, or nothing. */
export type EntityListOpen =
  | { readonly type: 'item'; readonly id: string }
  | { readonly type: 'create'; readonly selected: boolean }
  | undefined

/**
 * The Groups & tags tab as sections that open in place: which section is open (groups or tags), and in each list
 * which item or create card is open. `reveal` counts requests to bring the open item into view after it opened
 * other than by its own heading (a create, a duplicate).
 */
export interface EntitiesInspectorState {
  readonly section: EntityKind | undefined
  readonly group: EntityListOpen
  readonly tag: EntityListOpen
  readonly reveal: number
}

export const INITIAL_ENTITIES_STATE: EntitiesInspectorState = { section: undefined, group: undefined, tag: undefined, reveal: 0 }

/** Opens one entity in place: its section, then its item in the list, and asks to bring it into view. */
export function openEntity(state: EntitiesInspectorState, focus: Exclude<EntityFocus, undefined>): EntitiesInspectorState {
  return { ...state, section: focus.kind, [focus.kind]: { type: 'item', id: focus.id }, reveal: state.reveal + 1 }
}

export function filterEntities<T extends KeyGroup | KeyTag>(entities: readonly T[], query: string): T[] {
  const needle = query.trim().toLocaleLowerCase()
  if (needle === '') return [...entities]
  return entities.filter(entity => entity.name.toLocaleLowerCase().includes(needle)
    || entity.id.toLocaleLowerCase().includes(needle))
}

/**
 * The list as the search leaves it, keeping the open item even when it no longer matches, so an item being
 * edited (renamed past the search, say) never vanishes from under the reader. `outside` marks it.
 */
export function visibleEntities<T extends KeyGroup | KeyTag>(entities: readonly T[], query: string, openId: string | undefined):
  { readonly entity: T; readonly outside: boolean }[] {
  const matching = new Set(filterEntities(entities, query).map(entity => entity.id))
  return entities.filter(entity => matching.has(entity.id) || entity.id === openId)
    .map(entity => ({ entity, outside: !matching.has(entity.id) }))
}

export function entityWarnings(issues: readonly ValidationIssue[], kind: EntityKind, id?: string): ValidationIssue[] {
  const prefix = kind === 'group' ? 'groups[' : 'tags['
  return issues.filter(issue => issue.severity === 'warning' && issue.path.startsWith(prefix)
    && (id === undefined || issue.entityId === id))
}

/** An open item that no longer exists (deleted, or gone with a new document) closes. */
export function reconcileEntitiesState(state: EntitiesInspectorState,
  groups: readonly KeyGroup[], tags: readonly KeyTag[]): EntitiesInspectorState {
  const keep = (open: EntityListOpen, entities: readonly (KeyGroup | KeyTag)[]) =>
    open?.type === 'item' && !entities.some(entity => entity.id === open.id) ? undefined : open
  const group = keep(state.group, groups)
  const tag = keep(state.tag, tags)
  return group === state.group && tag === state.tag ? state : { ...state, group, tag }
}
