import { useEffect, useRef, useState } from 'react'
import type { KeyboardLayout } from '../../../core/model/layout'
import type { Point } from '../../../core/model/geometry'
import type { DocumentOperation, DocumentTransactionStatus } from '../../../core/editor/documentTransaction'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { KeyPalettePreset } from '../palette/presets'
import { copyGroupPayload, copyKeysPayload, deleteKeys, prepareAddKey, prepareDuplicatePayload } from './lifecycleCommands'
import type { PreparedLifecycleCommand } from './lifecycleCommands'
import { acceptLifecycleIds, acceptPaste, createLifecycleSession, observeLifecycleIds, preparePaste,
  reserveLifecycleIds, resetLifecycleSession, setClipboardPayload } from './lifecycleSession'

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

/** One runtime per Editor / Document session; all writes still use the shared transaction. */
export function useKeyLifecycle(sourceLayout: KeyboardLayout, editor: Editor, discardDrafts: () => void,
  documentSession: object = sourceLayout) {
  const [session] = useState(() => createLifecycleSession(sourceLayout))
  const source = useRef(documentSession)
  const [revision, refresh] = useState(0)
  const [groupFocus, setGroupFocus] = useState<LifecycleGroupActions['focus']>()
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (source.current === documentSession) return
    source.current = documentSession
    resetLifecycleSession(session, sourceLayout)
    setGroupFocus(undefined)
    setMessage('')
    refresh(value => value + 1)
  }, [documentSession, session, sourceLayout])
  useEffect(() => { observeLifecycleIds(session.ids, editor.getLayout()) }, [editor, session])
  const replaceSession = (next: KeyboardLayout) => {
    resetLifecycleSession(session, next)
    setGroupFocus(undefined)
    setMessage('')
    refresh(value => value + 1)
  }
  const commitDocument = (operation: DocumentOperation) => {
    const status = editor.applyDocumentOperation(operation)
    if (status === 'committed') observeLifecycleIds(session.ids, editor.getLayout())
    return status
  }
  const finish = (prepared: PreparedLifecycleCommand | undefined, label: string) => {
    if (!prepared || editor.isInteractionActive()) return false
    const status = commitDocument(prepared.operation)
    if (status !== 'committed') {
      if (status === 'rejected') setMessage(`${label} could not be applied. Check the document errors.`)
      return false
    }
    acceptLifecycleIds(session.ids, prepared.reservation)
    if (prepared.addedKeyIds.length > 0) editor.selectKeyIds(prepared.addedKeyIds)
    if (prepared.addedGroupId) setGroupFocus({ id: prepared.addedGroupId, revision: revision + 1 })
    setMessage(label)
    refresh(value => value + 1)
    return true
  }
  const copy = (groupId?: string) => {
    if (editor.isInteractionActive()) return
    discardDrafts()
    const layout = editor.getLayout()
    const payload = groupId === undefined ? copyKeysPayload(layout, editor.getSelection().selectedKeyIds)
      : copyGroupPayload(layout, groupId)
    if (setClipboardPayload(session, payload)) {
      setMessage(groupId === undefined ? 'Keys copied to internal clipboard.' : 'Group copied to internal clipboard.')
      refresh(value => value + 1)
    }
  }
  const duplicate = (groupId?: string) => {
    if (editor.isInteractionActive()) return
    discardDrafts()
    const layout = editor.getLayout()
    const payload = groupId === undefined ? copyKeysPayload(layout, editor.getSelection().selectedKeyIds)
      : copyGroupPayload(layout, groupId)
    if (!payload) return
    const prepared = prepareDuplicatePayload(layout, session.ids, payload)
    if (!prepared) setMessage('Duplicate could not be applied. The copied bounds must have a finite positive width.')
    else finish(prepared, groupId === undefined ? 'Keys duplicated.' : 'Group duplicated.')
  }
  const paste = () => {
    if (editor.isInteractionActive()) return
    discardDrafts()
    const prepared = preparePaste(editor.getLayout(), session)
    if (!prepared && session.clipboard) setMessage('Paste could not be applied. The copied bounds or offset are invalid.')
    if (prepared && finish(prepared, 'Internal clipboard pasted.')) acceptPaste(session, prepared)
  }
  const remove = () => {
    if (editor.isInteractionActive()) return
    discardDrafts()
    const status = editor.applyDocumentOperation(deleteKeys(editor.getSelection().selectedKeyIds))
    if (status === 'committed') setMessage('Selected keys deleted. Undo restores the keys.')
    else if (status === 'rejected') setMessage('Delete could not be applied. Check the document errors.')
  }
  const add = (preset: KeyPalettePreset, position: Point) => {
    if (editor.isInteractionActive()) return false
    discardDrafts()
    return finish(prepareAddKey(editor.getLayout(), session.ids, { position,
      primary: preset.shape.primary, secondary: preset.shape.secondary, stepped: preset.shape.stepped }), 'Key added.')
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
