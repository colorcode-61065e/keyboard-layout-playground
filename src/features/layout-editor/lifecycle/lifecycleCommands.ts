import type { DocumentOperation } from '../../../core/editor/documentTransaction'
import { snapshotKeys, snapshotParts } from '../../../core/editor/history'
import { isKey, isPart, layoutItems, mapLayoutItems } from '../../../core/model/items'
import type { LayoutItem } from '../../../core/model/items'
import { createDefaultEncoder, createDefaultKey } from '../../../core/model/defaults'
import type { DefaultKeyOptions } from '../../../core/model/defaults'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import type { Key, KeyboardLayout, KeyGroup, LayoutPart, PartKind, TomlRunHint } from '../../../core/model/layout'
import type { Point } from '../../../core/model/geometry'
import type { KeySet } from '../palette/keySets'
import { reserveLifecycleIds } from './lifecycleSession'
import type { LifecycleIds, LifecycleIdReservation } from './lifecycleSession'

interface PayloadSnapshot {
  readonly keys: readonly Key[]
  readonly parts: readonly LayoutPart[]
  readonly boundsWidth?: number
  readonly runHints: readonly TomlRunHint[]
}
export type LifecyclePayload =
  | (PayloadSnapshot & { readonly kind: 'keys' })
  | (PayloadSnapshot & { readonly kind: 'group'; readonly group: Readonly<KeyGroup> })

export interface PreparedLifecycleCommand {
  readonly operation: DocumentOperation
  /** Of the added keys and parts, to select them. */
  readonly addedKeyIds: readonly string[]
  readonly addedGroupId?: string
  readonly reservation: LifecycleIdReservation
}

function payloadSnapshot(layout: KeyboardLayout, items: readonly LayoutItem[]): PayloadSnapshot {
  const keys = items.filter(isKey)
  const selected = new Set(keys.map(key => key.id))
  // Partial runs cannot describe newly copied keys. Hints are owned by the Copy snapshot.
  const runHints = structuredClone((layout.tomlRunHints ?? []).filter(hint =>
    hint.keyIds.length > 0 && hint.keyIds.every(id => selected.has(id))))
  runHints.forEach(hint => { Object.freeze(hint.keyIds); Object.freeze(hint) })
  const bounds = computeSelectionBounds(items)
  const boundsWidth = bounds && Object.values(bounds).every(Number.isFinite) ? bounds.maxX - bounds.minX : undefined
  return { keys: snapshotKeys(keys), parts: snapshotParts(items.filter(isPart)), runHints: Object.freeze(runHints), boundsWidth }
}

export function copyKeysPayload(layout: KeyboardLayout, selectedKeyIds: readonly string[]): LifecyclePayload | undefined {
  const selected = new Set(selectedKeyIds)
  const items = layoutItems(layout).filter(item => selected.has(item.id))
  return items.length === 0 ? undefined : Object.freeze({ kind: 'keys', ...payloadSnapshot(layout, items) })
}

export function copyGroupPayload(layout: KeyboardLayout, groupId: string): LifecyclePayload | undefined {
  const group = layout.groups.find(value => value.id === groupId)
  if (group === undefined) return undefined
  return Object.freeze({ kind: 'group', group: Object.freeze(structuredClone(group)),
    ...payloadSnapshot(layout, layoutItems(layout).filter(item => item.groupId === groupId)) })
}

export function nextCopiedGroupName(sourceName: string, groups: readonly KeyGroup[]): string {
  const names = new Set(groups.map(group => group.name))
  let ordinal = 1
  let candidate = `${sourceName} (copy)`
  while (names.has(candidate)) candidate = `${sourceName} (copy ${++ordinal})`
  return candidate
}

/** Allocate once for a complete candidate; the caller accepts the reservation only after commit. */
export function prepareAddKey(layout: KeyboardLayout, ids: LifecycleIds,
  options: Omit<DefaultKeyOptions, 'id'>): PreparedLifecycleCommand {
  const reservation = reserveLifecycleIds(layout, ids, { keys: 1 })
  const key = createDefaultKey({ ...options, id: reservation.keyIds[0] })
  return { reservation, addedKeyIds: reservation.keyIds, operation: {
    affectedKeyIds: reservation.keyIds,
    update: current => ({ ...current, keys: [...current.keys, structuredClone(key)] }),
  } }
}

export function prepareAddPart(layout: KeyboardLayout, ids: LifecycleIds, kind: PartKind, position: Point): PreparedLifecycleCommand {
  const reservation = reserveLifecycleIds(layout, ids, { parts: [kind] })
  const part = createDefaultEncoder({ id: reservation.partIds[0], position })
  return { reservation, addedKeyIds: reservation.partIds, operation: {
    affectedKeyIds: reservation.partIds,
    update: current => ({ ...current, parts: [...current.parts, structuredClone(part)] }),
  } }
}

/** Every key of a set in one operation, with its runs; no Group. */
export function prepareAddKeySet(layout: KeyboardLayout, ids: LifecycleIds, set: KeySet, position: Point): PreparedLifecycleCommand {
  const reservation = reserveLifecycleIds(layout, ids, { keys: set.keys.length })
  const keys = set.keys.map((key, index): Key => ({ ...structuredClone(key), id: reservation.keyIds[index],
    position: { x: position.x + key.position.x, y: position.y + key.position.y } }))
  const hints = set.runs.map(run => ({ direction: run.direction, keyIds: reservation.keyIds.slice(run.start, run.start + run.length) }))
  return { reservation, addedKeyIds: reservation.keyIds, operation: {
    affectedKeyIds: reservation.keyIds,
    update: current => appendKeys(current, keys, hints),
  } }
}

/** Existing hints keep their order and contents; the new ones follow, by the final position of their first key. */
function appendKeys(current: KeyboardLayout, added: readonly Key[], hints: readonly Omit<TomlRunHint, 'sourceOrder'>[]): KeyboardLayout {
  const keys = [...current.keys, ...structuredClone(added)]
  if (hints.length === 0) return { ...current, keys }
  const firstOrder = Math.max(-1, ...(current.tomlRunHints ?? []).map(hint => hint.sourceOrder)) + 1
  const place = new Map(keys.map((key, index) => [key.id, index]))
  const appended = [...hints].sort((a, b) => place.get(a.keyIds[0])! - place.get(b.keyIds[0])!)
    .map((hint, index): TomlRunHint => ({ ...structuredClone(hint), sourceOrder: firstOrder + index }))
  return { ...current, keys, tomlRunHints: [...(current.tomlRunHints ?? []), ...appended] }
}

/** Duplicate and Paste share the exact snapshot, clone, ID mapping and translation path. */
export function prepareDuplicatePayload(layout: KeyboardLayout, ids: LifecycleIds,
  payload: LifecyclePayload, copyNumber = 1): PreparedLifecycleCommand | undefined {
  if (!Number.isSafeInteger(copyNumber) || copyNumber < 1) return undefined
  // Width is captured from Formal World geometry, including rotated Primary/Secondary.
  // Empty Groups have no bounds and need no translation.
  const width = payload.boundsWidth
  const count = payload.keys.length + payload.parts.length
  if (count > 0 && (width === undefined || !Number.isFinite(width) || width <= 0)) return undefined
  const translationX = count === 0 ? 0 : copyNumber * width!
  if (!Number.isFinite(translationX)) return undefined
  const reservation = reserveLifecycleIds(layout, ids, { keys: payload.keys.length, parts: payload.parts.map(part => part.kind), groups: payload.kind === 'group' ? 1 : 0 })
  const addedGroupId = reservation.groupIds[0]
  const mapping = new Map(payload.keys.map((key, index) => [key.id, reservation.keyIds[index]]))
  const copyOf = <T extends LayoutItem>(source: T, id: string): T => ({ ...structuredClone(source), id,
    position: { x: source.position.x + translationX, y: source.position.y },
    ...(addedGroupId === undefined ? {} : { groupId: addedGroupId }) })
  const parts = payload.parts.map((source, index) => copyOf(source, reservation.partIds[index]))
  const keys: Key[] = payload.keys.map(source => {
    const key = copyOf(source, mapping.get(source.id)!)
    // Formal/KLE semantic values survive; this is no longer the original imported KLE entity.
    delete key.kleRoundTrip
    return key
  })
  const group = payload.kind === 'group' ? { ...structuredClone(payload.group), id: addedGroupId!,
    name: nextCopiedGroupName(payload.group.name, layout.groups) } : undefined
  const addedKeyIds = [...reservation.keyIds, ...reservation.partIds]
  return { reservation, addedKeyIds,
    ...(addedGroupId === undefined ? {} : { addedGroupId }), operation: {
      affectedKeyIds: addedKeyIds,
      update: current => {
        const next = appendKeys({ ...current, parts: [...current.parts, ...structuredClone(parts)] }, keys, payload.runHints.map(hint => ({ ...hint,
          keyIds: hint.keyIds.map(id => mapping.get(id)!) })))
        return group === undefined ? next : { ...next, groups: [...current.groups, structuredClone(group)] }
      },
    } }
}

export function deleteKeys(selectedKeyIds: readonly string[]): DocumentOperation {
  const selected = new Set(selectedKeyIds)
  return { affectedKeyIds: [...selected], update: layout => mapLayoutItems(layout, item => selected.has(item.id) ? undefined : item) }
}
