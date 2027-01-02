import { nextEntityId } from '../../../core/model/id'
import { layoutItems } from '../../../core/model/items'
import type { KeyboardLayout, PartKind } from '../../../core/model/layout'
import { prepareDuplicatePayload } from './lifecycleCommands'
import type { LifecyclePayload, PreparedLifecycleCommand } from './lifecycleCommands'

export interface LifecycleIds {
  /** Of keys and parts, which share one set of IDs. */
  readonly issuedKeyIds: Set<string>
  readonly issuedGroupIds: Set<string>
}
export interface LifecycleIdReservation {
  readonly keyIds: readonly string[]
  readonly partIds: readonly string[]
  readonly groupIds: readonly string[]
}
export interface LifecycleSession {
  readonly ids: LifecycleIds
  clipboard?: LifecyclePayload
  pasteCount: number
}
export interface PreparedPaste extends PreparedLifecycleCommand {
  readonly pasteNumber: number
}

/** This state belongs to one mounted Document session, never to Model or History. */
export function createLifecycleSession(layout: KeyboardLayout): LifecycleSession {
  return { ids: { issuedKeyIds: new Set(layoutItems(layout).map(key => key.id)),
    issuedGroupIds: new Set(layout.groups.map(group => group.id)) }, pasteCount: 0 }
}

/** Observe ordinary Entity creation too, before Undo/deletion can remove its maximum suffix. */
export function observeLifecycleIds(ids: LifecycleIds, layout: KeyboardLayout): void {
  layoutItems(layout).forEach(key => ids.issuedKeyIds.add(key.id))
  layout.groups.forEach(group => ids.issuedGroupIds.add(group.id))
}

export function reserveLifecycleIds(layout: KeyboardLayout, ids: LifecycleIds,
  count: { readonly keys?: number; readonly parts?: readonly PartKind[]; readonly groups?: number }): LifecycleIdReservation {
  const keyIds: string[] = []
  const groupIds: string[] = []
  const occupiedKeys = [...ids.issuedKeyIds, ...layoutItems(layout).map(key => key.id)]
  const occupiedGroups = [...ids.issuedGroupIds, ...layout.groups.map(group => group.id)]
  // The first ID is above every other, so the rest follow it without another search: a set can add hundreds.
  const first = (count.keys ?? 0) > 0 ? BigInt(nextEntityId(occupiedKeys, 'key').slice('key-'.length)) : 0n
  for (let index = 0; index < (count.keys ?? 0); index++) keyIds.push(`key-${first + BigInt(index)}`)
  const partIds: string[] = []
  for (const kind of count.parts ?? []) partIds.push(nextEntityId([...occupiedKeys, ...partIds], kind))
  for (let index = 0; index < (count.groups ?? 0); index++) {
    const id = nextEntityId(occupiedGroups, 'group')
    groupIds.push(id)
    occupiedGroups.push(id)
  }
  return { keyIds, partIds, groupIds }
}

export function acceptLifecycleIds(ids: LifecycleIds, reservation: LifecycleIdReservation): void {
  for (const id of [...reservation.keyIds, ...reservation.partIds]) ids.issuedKeyIds.add(id)
  reservation.groupIds.forEach(id => ids.issuedGroupIds.add(id))
}

export function setClipboardPayload(session: LifecycleSession, payload: LifecyclePayload | undefined): boolean {
  if (payload === undefined) return false
  // Payload creators already own/freeze their nested snapshot; they never alias a live document.
  session.clipboard = payload
  session.pasteCount = 0
  return true
}

export function preparePaste(layout: KeyboardLayout, session: LifecycleSession): PreparedPaste | undefined {
  if (session.clipboard === undefined) return undefined
  const pasteNumber = session.pasteCount + 1
  const prepared = prepareDuplicatePayload(layout, session.ids, session.clipboard, pasteNumber)
  return prepared === undefined ? undefined : { ...prepared, pasteNumber }
}

/** Invoke only for a committed Paste. Undo, Redo, rejection and no-op do not advance a series. */
export function acceptPaste(session: LifecycleSession, prepared: PreparedPaste): void {
  acceptLifecycleIds(session.ids, prepared.reservation)
  session.pasteCount = prepared.pasteNumber
}

/** Explicit New/Import/document-replacement boundary; ordinary commits and undo do not call it. */
export function resetLifecycleSession(session: LifecycleSession, layout: KeyboardLayout): void {
  session.ids.issuedKeyIds.clear()
  session.ids.issuedGroupIds.clear()
  observeLifecycleIds(session.ids, layout)
  delete session.clipboard
  session.pasteCount = 0
}
