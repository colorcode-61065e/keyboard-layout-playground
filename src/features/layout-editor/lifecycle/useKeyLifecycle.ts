import { useEffect, useRef, useState } from 'react'
import type { KeyboardLayout } from '../../../core/model/layout'
import type { Point } from '../../../core/model/geometry'
import type { DocumentOperation, DocumentTransactionStatus } from '../../../core/editor/documentTransaction'
import type { SelectionState } from '../../../core/editor/selectionState'
import { isPart, layoutItems } from '../../../core/model/items'
import { isKeySet, isPartPreset } from '../palette/keySets'
import type { PlacementItem } from '../palette/keySets'
import { copyGroupPayload, copyKeysPayload, deleteKeys, prepareAddKey, prepareAddKeySet, prepareAddPart, prepareDuplicatePayload } from './lifecycleCommands'
import type { PreparedLifecycleCommand } from './lifecycleCommands'
import { acceptLifecycleIds, acceptPaste, createLifecycleSession, observeLifecycleIds, preparePaste,
  reserveLifecycleIds, resetLifecycleSession, setClipboardPayload } from './lifecycleSession'
import type { UiMessageCode, UiMessageDescriptor } from '../feedback/uiMessageDescriptor'

export interface LifecycleGroupActions {
  readonly nextGroupId: string
  readonly focus?: { readonly id: string; readonly revision: number }
  readonly copyGroup: (id: string) => void
  readonly duplicateGroup: (id: string) => void
}
interface Editor {
  formalLayout: KeyboardLayout
  getLayout: () => KeyboardLayout
  getSelection: () => SelectionState
  isInteractionActive: () => boolean
  applyDocumentOperation: (operation: DocumentOperation) => DocumentTransactionStatus
  selectKeyIds: (ids: readonly string[]) => void
}

/** How many keys, and how many parts where there are any: the message then names both. */
const counts = (keys: number, parts: number) => ({ count: keys, ...(parts > 0 ? { parts } : {}) })

/** One runtime per Editor / Document session; all writes still use the shared transaction. */
export function useKeyLifecycle(sourceLayout: KeyboardLayout, editor: Editor, discardDrafts: () => void,
  documentSession: object = sourceLayout) {
  const [session] = useState(() => createLifecycleSession(sourceLayout))
  const source = useRef(documentSession)
  const [revision, refresh] = useState(0)
  const [groupFocus, setGroupFocus] = useState<LifecycleGroupActions['focus']>()
  const [message, setMessage] = useState<UiMessageDescriptor>()
  useEffect(() => {
    if (source.current === documentSession) return
    source.current = documentSession
    resetLifecycleSession(session, sourceLayout)
    setGroupFocus(undefined)
    setMessage(undefined)
    refresh(value => value + 1)
  }, [documentSession, session, sourceLayout])
  useEffect(() => { observeLifecycleIds(session.ids, editor.getLayout()) }, [editor, session])
  const replaceSession = (next: KeyboardLayout) => {
    resetLifecycleSession(session, next)
    setGroupFocus(undefined)
    setMessage(undefined)
    refresh(value => value + 1)
  }
  const commitDocument = (operation: DocumentOperation) => {
    const status = editor.applyDocumentOperation(operation)
    if (status === 'committed') observeLifecycleIds(session.ids, editor.getLayout())
    return status
  }
  const finish = (prepared: PreparedLifecycleCommand | undefined, successCode: UiMessageCode,
    rejectedCode: UiMessageCode) => {
    if (!prepared || editor.isInteractionActive()) return false
    const status = commitDocument(prepared.operation)
    if (status !== 'committed') {
      if (status === 'rejected') setMessage({ code: rejectedCode, kind: 'alert' })
      return false
    }
    acceptLifecycleIds(session.ids, prepared.reservation)
    if (prepared.addedKeyIds.length > 0) editor.selectKeyIds(prepared.addedKeyIds)
    if (prepared.addedGroupId) setGroupFocus({ id: prepared.addedGroupId, revision: revision + 1 })
    const parts = prepared.reservation.partIds.length
    setMessage({ code: successCode, kind: 'status',
      ...(prepared.addedKeyIds.length > 0 ? { values: counts(prepared.addedKeyIds.length - parts, parts) } : {}) })
    refresh(value => value + 1)
    return true
  }
  const copy = (groupId?: string) => {
    if (editor.isInteractionActive()) return
    discardDrafts()
    const layout = editor.getLayout()
    const payload = groupId === undefined ? copyKeysPayload(layout, editor.getSelection().selectedKeyIds)
      : copyGroupPayload(layout, groupId)
    if (!payload) {
      setMessage({ code: 'lifecycle-selection-required', kind: 'alert' })
      return
    }
    if (setClipboardPayload(session, payload)) {
      setMessage({ code: groupId === undefined ? 'lifecycle-keys-copied' : 'lifecycle-group-copied',
        kind: 'status', values: counts(payload.keys.length, payload.parts.length) })
      refresh(value => value + 1)
    }
  }
  const duplicate = (groupId?: string) => {
    if (editor.isInteractionActive()) return
    discardDrafts()
    const layout = editor.getLayout()
    const payload = groupId === undefined ? copyKeysPayload(layout, editor.getSelection().selectedKeyIds)
      : copyGroupPayload(layout, groupId)
    if (!payload) { setMessage({ code: 'lifecycle-selection-required', kind: 'alert' }); return }
    const prepared = prepareDuplicatePayload(layout, session.ids, payload)
    if (!prepared) setMessage({ code: 'lifecycle-invalid-duplicate-offset', kind: 'alert' })
    else finish(prepared, groupId === undefined ? 'lifecycle-keys-duplicated' : 'lifecycle-group-duplicated',
      'lifecycle-duplicate-rejected')
  }
  const paste = () => {
    if (editor.isInteractionActive()) return
    discardDrafts()
    const prepared = preparePaste(editor.getLayout(), session)
    if (!prepared && !session.clipboard) setMessage({ code: 'lifecycle-clipboard-empty', kind: 'alert' })
    else if (!prepared) setMessage({ code: 'lifecycle-invalid-paste-offset', kind: 'alert' })
    if (prepared && finish(prepared, 'lifecycle-keys-pasted', 'lifecycle-paste-rejected')) acceptPaste(session, prepared)
  }
  const remove = () => {
    if (editor.isInteractionActive()) return
    discardDrafts()
    const selected = editor.getSelection().selectedKeyIds
    if (selected.length === 0) { setMessage({ code: 'lifecycle-selection-required', kind: 'alert' }); return }
    const parts = layoutItems(editor.getLayout()).filter(item => isPart(item) && selected.includes(item.id)).length
    const status = editor.applyDocumentOperation(deleteKeys(selected))
    if (status === 'committed') setMessage({ code: 'lifecycle-keys-deleted', kind: 'status', values: counts(selected.length - parts, parts) })
    else if (status === 'rejected') setMessage({ code: 'lifecycle-delete-rejected', kind: 'alert' })
  }
  const add = (preset: PlacementItem, position: Point) => {
    if (editor.isInteractionActive()) return false
    discardDrafts()
    if (isKeySet(preset)) return finish(prepareAddKeySet(editor.getLayout(), session.ids, preset, position),
      'lifecycle-keys-added', 'lifecycle-add-rejected')
    if (isPartPreset(preset)) return finish(prepareAddPart(editor.getLayout(), session.ids, preset.part, position),
      'lifecycle-part-added', 'lifecycle-part-add-rejected')
    return finish(prepareAddKey(editor.getLayout(), session.ids, { position,
      primary: preset.shape.primary, secondary: preset.shape.secondary, stepped: preset.shape.stepped }),
    'lifecycle-key-added', 'lifecycle-add-rejected')
  }
  const groupActions: LifecycleGroupActions = {
    nextGroupId: reserveLifecycleIds(editor.formalLayout, session.ids, { groups: 1 }).groupIds[0],
    focus: groupFocus, copyGroup: id => copy(id), duplicateGroup: id => duplicate(id),
  }
  const clipboard = session.clipboard
  return { add, replaceSession, commitDocument, copy: () => copy(), duplicate: () => duplicate(), paste, remove, groupActions, message,
    clipboardLabel: clipboard ? `${clipboard.kind === 'group' ? 'Group' : 'Keys'} · ${clipboard.keys.length} keys · ${session.pasteCount} pastes` : 'Empty',
    clipboardKind: clipboard?.kind, clipboardKeyCount: clipboard?.keys.length ?? 0,
    canPaste: clipboard !== undefined, pasteCount: session.pasteCount,
    issuedKeyCount: session.ids.issuedKeyIds.size, issuedGroupCount: session.ids.issuedGroupIds.size }
}
