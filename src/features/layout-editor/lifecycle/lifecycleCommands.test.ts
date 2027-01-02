import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import { commitDocument } from '../../../core/editor/documentTransaction'
import { createHistory, redoDocument, undoDocument } from '../../../core/editor/history'
import type { HistoryState } from '../../../core/editor/history'
import { reconcileSelection, selectKeys } from '../../../core/editor/selectionState'
import { createDefaultGroup, createDefaultKey, createDefaultLayout, createDefaultTag } from '../../../core/model/defaults'
import { LEGEND_POSITIONS } from '../../../core/model/layout'
import type { KeyboardLayout } from '../../../core/model/layout'
import { copyGroupPayload, copyKeysPayload, deleteKeys, nextCopiedGroupName, prepareAddKey, prepareDuplicatePayload } from './lifecycleCommands'
import type { PreparedLifecycleCommand } from './lifecycleCommands'
import { acceptLifecycleIds, acceptPaste, createLifecycleSession, observeLifecycleIds, preparePaste, reserveLifecycleIds, resetLifecycleSession, setClipboardPayload } from './lifecycleSession'
import type { LifecycleSession } from './lifecycleSession'

function fixture(count = 3): KeyboardLayout {
  const layout = createDefaultLayout({ name: 'Lifecycle' })
  layout.keys = Array.from({ length: count }, (_, index) => createDefaultKey({ id: `key-${index + 1}`,
    position: { x: index + .13, y: -.27 }, primary: { width: 1, height: 1 } }))
  layout.groups = [createDefaultGroup('group-7', ' Raw Name ')]
  layout.tags = [createDefaultTag('tag-1', 'One')]
  layout.keys.forEach(key => { key.groupId = 'group-7'; key.tagIds = ['tag-1'] })
  return layout
}
function commit(layout: KeyboardLayout, session: LifecycleSession, prepared: PreparedLifecycleCommand, history = createHistory()) {
  const result = commitDocument(layout, history, prepared.operation)
  if (result.status === 'committed') acceptLifecycleIds(session.ids, prepared.reservation)
  return result
}
function duplicate(layout: KeyboardLayout, session = createLifecycleSession(layout), selected = layout.keys.map(key => key.id), history?: HistoryState) {
  return commit(layout, session, prepareDuplicatePayload(layout, session.ids, copyKeysPayload(layout, selected)!)!, history)
}
function paste(layout: KeyboardLayout, session: LifecycleSession, history = createHistory()) {
  const prepared = preparePaste(layout, session)!
  const result = commitDocument(layout, history, prepared.operation)
  if (result.status === 'committed') acceptPaste(session, prepared)
  return result
}

// UI creation and duplication deliberately use different paths: defaults must not leak into copies.
describe('Lifecycle candidates and raw snapshots', () => {
  it('adds through the shared default factory without inheriting selection style or membership', () => {
    const layout = fixture()
    layout.keys[0].legend.text.center = 'Source'
    const session = createLifecycleSession(layout)
    const prepared = prepareAddKey(layout, session.ids, { position: { x: -1.13, y: 0 }, primary: { width: .84, height: .84 } })
    expect(layout.keys).toHaveLength(3)
    expect(session.ids.issuedKeyIds.size).toBe(3)
    const result = commit(layout, session, prepared)
    const key = result.layout.keys.at(-1)!
    expect(key).toMatchObject({ id: 'key-4', position: { x: -1.13, y: 0 }, rotation: 0,
      shape: { primary: { width: .84, height: .84 } }, keycapStyle: { profile: 'LAK' }, switchMount: 'choc-v2',
      legend: { text: {}, defaultSize: 5 }, tagIds: [] })
    expect(key.groupId).toBeUndefined()
    expect(key.kleRoundTrip).toBeUndefined()
    expect(result.history.past).toHaveLength(1)
  })

  it.each([1, 2, 3])('duplicates %s keys atomically in model order and appends them', count => {
    const layout = fixture()
    const selected = layout.keys.slice(0, count).reverse().map(key => key.id)
    const result = duplicate(layout, undefined, [...selected, selected[0], 'dead'])
    expect(result.status).toBe('committed')
    expect(result.layout.keys.slice(0, 3)).toEqual(layout.keys)
    expect(result.layout.keys.slice(3).map(key => key.id)).toEqual(Array.from({ length: count }, (_, i) => `key-${4 + i}`))
    expect(result.layout.keys.slice(3).map(key => key.position.x)).toEqual(layout.keys.slice(0, count).map(key => key.position.x + count))
    expect(result.layout.groups).toEqual(layout.groups)
    expect(result.layout.tags).toEqual(layout.tags)
    expect(result.history.past).toHaveLength(1)
    expect(selectKeys(result.layout.keys, result.layout.keys.slice(3).reverse().map(key => key.id)))
      .toEqual({ selectedKeyIds: result.layout.keys.slice(3).map(key => key.id), activeKeyId: 'key-4' })
  })

  it.each([undefined, 3, 5])('preserves Legend raw defaults %s without creation defaults', size => {
    const layout = fixture(1)
    delete layout.keys[0].legend.defaultSize
    if (size !== undefined) layout.keys[0].legend.defaultSize = size
    delete layout.keys[0].switchMount
    const result = duplicate(layout)
    expect(result.layout.keys[1].legend).toEqual(layout.keys[0].legend)
    expect(Object.hasOwn(result.layout.keys[1].legend, 'defaultSize')).toBe(size !== undefined)
    expect(Object.hasOwn(result.layout.keys[1], 'switchMount')).toBe(false)
  })

  it('preserves rotation, ISO, stepped, JEWEL, all Legend slots, raw colors, warnings and KLE meaning', () => {
    const layout = fixture()
    layout.keys[0] = { ...layout.keys[0], rotation: 137.123456789 }
    layout.keys[0] = { ...layout.keys[0], shape: { primary: { width: 1.25, height: 2 }, secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }, stepped: false } }
    layout.keys[1] = { ...layout.keys[1], shape: { primary: { width: 1.25, height: 1 }, secondary: { offsetX: 0, offsetY: 0, width: 1.75, height: 1 }, stepped: true } }
    layout.keys[1].keycapStyle = { profile: 'JEWEL', baseColor: 'raw base', stoneColor: '#123abc', profileRow: 1 }
    layout.keys[2].shape.primary.width = .77
    layout.keys[2].groupId = 'gone-group'
    layout.keys[2].tagIds = ['gone-tag', 'tag-1', 'gone-tag', 'tag-1']
    const key = layout.keys[0]
    key.legend.defaultColor = 'raw color'
    key.kleSemantic = { nub: true, ghost: true, decal: false, switchBrand: ' raw ', switchType: 'type' }
    key.kleRoundTrip = { originalPosition: { x: 2, y: 3 }, originalRotation: { x: 1, y: 1, angle: 20 } }
    key.legend.kleHtml = {}
    LEGEND_POSITIONS.forEach((position, index) => {
      key.legend.text[position] = `  ${position}\nline  `
      key.legend.colors[position] = `raw ${index}`
      key.legend.sizes[position] = index % 9 + 1
      key.legend.kleHtml![position] = `<script>${position}</script>`
    })
    const result = duplicate(layout)
    expect(result.status).toBe('committed')
    const bounds = computeSelectionBounds(layout.keys)!
    result.layout.keys.slice(3).forEach((copy, index) => {
      const expected = { ...structuredClone(layout.keys[index]), id: `key-${index + 4}` }
      expected.position.x += bounds.maxX - bounds.minX
      delete expected.kleRoundTrip
      expect(copy).toEqual(expected)
    })
    expect(result.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: 'color.non_canonical', severity: 'warning' }),
      expect.objectContaining({ code: 'reference.missing_group', severity: 'warning' }),
      expect.objectContaining({ code: 'reference.missing_tag', severity: 'warning' }),
      expect.objectContaining({ code: 'reference.duplicate_tag', severity: 'warning' }),
      expect.objectContaining({ code: 'switch.incompatible_width', severity: 'warning' }),
    ]))
    expect(layout.keys[0].kleRoundTrip).toBeDefined()
  })

  it('uses one translation in free mode with rectangular grid, preserving fractional relative positions (property)', () => {
    fc.assert(fc.property(fc.integer({ min: -10000, max: 10000 }), fc.integer({ min: -10000, max: 10000 }), (x, y) => {
      const layout = fixture(2)
      layout.editor.snapMode = 'free'
      layout.editor.gridSpacing = { x: .125, y: 17 / 19.05 }
      layout.keys[1] = { ...layout.keys[1], position: { x: x / 1000, y: y / 1000 } }
      const result = duplicate(layout)
      const width = Math.max(...layout.keys.map(key => key.position.x + key.shape.primary.width))
        - Math.min(...layout.keys.map(key => key.position.x))
      result.layout.keys.slice(2).forEach((copy, index) => {
        expect(copy.position).toEqual({ x: layout.keys[index].position.x + width, y: layout.keys[index].position.y })
        expect(copy.rotation).toBe(layout.keys[index].rotation)
        expect(copy.shape).toEqual(layout.keys[index].shape)
      })
      expect(result.layout.keys[3].position.x - result.layout.keys[2].position.x)
        .toBeCloseTo(layout.keys[1].position.x - layout.keys[0].position.x, 12)
    }), { seed: 20260918, numRuns: 80 })
  })

  it('copies Group explicitly, preserving raw color, appending members, and not cloning Tags', () => {
    const layout = fixture()
    layout.groups[0].color = 'raw group color'
    const session = createLifecycleSession(layout)
    const prepared = prepareDuplicatePayload(layout, session.ids, copyGroupPayload(layout, 'group-7')!)!
    const result = commit(layout, session, prepared)
    expect(result.layout.groups).toEqual([...layout.groups, { id: 'group-8', name: ' Raw Name  (copy)', color: 'raw group color' }])
    expect(prepared.addedGroupId).toBe('group-8')
    expect(result.layout.keys.slice(3).every(key => key.groupId === 'group-8')).toBe(true)
    expect(result.layout.keys.slice(3).map(key => key.tagIds)).toEqual([['tag-1'], ['tag-1'], ['tag-1']])
    expect(result.layout.tags).toEqual(layout.tags)
    expect(result.history.past).toHaveLength(1)
    const undone = undoDocument(result.history, result.layout)
    expect(undone.layout).toEqual(layout)
    expect(redoDocument(undone.history, undone.layout).layout).toEqual(result.layout)
  })

  it('permits an empty Group duplicate and leaves selection IDs available for reconciliation', () => {
    const layout = fixture()
    layout.groups.push(createDefaultGroup('group-9', 'Empty'))
    const session = createLifecycleSession(layout)
    const prepared = prepareDuplicatePayload(layout, session.ids, copyGroupPayload(layout, 'group-9')!)!
    const result = commit(layout, session, prepared)
    const selection = selectKeys(layout.keys, ['key-2'])
    expect(prepared.addedKeyIds).toEqual([])
    expect(prepared.addedGroupId).toBe('group-10')
    expect(result.layout.keys).toEqual(layout.keys)
    expect(reconcileSelection(result.layout.keys, selection)).toEqual(selection)
    expect(result.history.past).toHaveLength(1)
  })

  it('generates copy names by exact raw equality without case folding or trimming', () => {
    const names = ['Name (copy)', 'Name (copy 2)', 'Name (copy 4)', 'name (copy 3)', ' Name (copy)']
    const groups = names.map((name, index) => createDefaultGroup(String(index), name))
    expect(nextCopiedGroupName('Name', groups)).toBe('Name (copy 3)')
    expect(nextCopiedGroupName(' Name ', groups)).toBe(' Name  (copy)')
    expect(nextCopiedGroupName('', [])).toBe(' (copy)')
  })

  it('has no payload for dead/empty key selection or nonexistent Group', () => {
    const layout = fixture()
    expect(copyKeysPayload(layout, [])).toBeUndefined()
    expect(copyKeysPayload(layout, ['dead'])).toBeUndefined()
    expect(copyGroupPayload(layout, 'dead')).toBeUndefined()
  })
})

describe('Internal Clipboard and Paste series', () => {
  it('owns an immutable independent Copy snapshot, including Group and hints', () => {
    const layout = fixture()
    layout.tomlRunHints = [{ keyIds: ['key-1', 'key-2', 'key-3'], sourceOrder: 0, direction: 'row', pitchUnit: 'mm' }]
    const payload = copyGroupPayload(layout, 'group-7')!
    const before = structuredClone(payload)
    layout.keys[0].legend.text.center = 'Changed source'
    layout.groups[0].name = 'Changed Group'
    layout.tomlRunHints[0].keyIds.pop()
    layout.keys.splice(0, 3)
    layout.groups.splice(0, 1)
    expect(payload).toEqual(before)
    expect(Object.isFrozen(payload.keys[0].legend.text)).toBe(true)
    expect(Object.isFrozen(payload.runHints[0].keyIds)).toBe(true)
    expect(payload.kind === 'group' && Object.isFrozen(payload.group)).toBe(true)
  })

  it('Copy changes neither Document nor History, and Duplicate does not overwrite Clipboard', () => {
    const layout = fixture()
    const before = structuredClone(layout)
    const session = createLifecycleSession(layout)
    const history = createHistory()
    setClipboardPayload(session, copyKeysPayload(layout, ['key-2']))
    const payload = session.clipboard
    const result = duplicate(layout, session, ['key-1'], history)
    expect(session.clipboard).toBe(payload)
    expect(layout).toEqual(before)
    expect(history.past).toEqual([])
    expect(result.history.past).toHaveLength(1)
    expect(session.pasteCount).toBe(0)
  })

  it('bases each Paste on the copied World width despite Grid and pasted-key changes', () => {
    const layout = fixture(1)
    layout.editor.gridSpacing = { x: .125, y: .4 }
    const session = createLifecycleSession(layout)
    setClipboardPayload(session, copyKeysPayload(layout, ['key-1']))
    const width = session.clipboard!.boundsWidth!
    layout.editor.gridSpacing = { x: 18 / 19.05, y: 17 / 19.05 }
    const first = paste(layout, session)
    first.layout.keys[1].position.x = 50
    first.layout.keys[1].legend.text.center = 'Edited new key'
    first.layout.editor.gridSpacing = { x: 2, y: 3 }
    const second = paste(first.layout, session, first.history)
    expect(second.layout.keys.at(-1)?.position).toEqual({ x: .13 + 2 * width, y: -.27 })
    expect(second.layout.keys.at(-1)?.legend.text).toEqual({})
    expect(session.clipboard?.boundsWidth).toBe(width)
    expect(session.pasteCount).toBe(2)
    expect(session.clipboard?.keys[0]).toEqual(layout.keys[0])
    expect(second.history.past).toHaveLength(2)
    const undone = undoDocument(second.history, second.layout)
    const redone = redoDocument(undone.history, undone.layout)
    expect(session.pasteCount).toBe(2)
    expect(redone.layout).toEqual(second.layout)
  })

  it('new Copy resets series and empty Copy/Paste are no-op', () => {
    const layout = fixture(1)
    const session = createLifecycleSession(layout)
    expect(preparePaste(layout, session)).toBeUndefined()
    expect(setClipboardPayload(session, undefined)).toBe(false)
    setClipboardPayload(session, copyKeysPayload(layout, ['key-1']))
    const first = paste(layout, session)
    expect(session.pasteCount).toBe(1)
    first.layout.keys[0].shape.primary.width = 2
    setClipboardPayload(session, copyKeysPayload(first.layout, ['key-1']))
    expect(session.pasteCount).toBe(0)
    expect(Object.hasOwn(session, 'pasteStep')).toBe(false)
    first.layout.editor.gridSpacing = { x: 2, y: 3 }
    const second = paste(first.layout, session)
    expect(second.layout.keys.at(-1)?.position).toEqual({ x: 2.13, y: -.27 })
  })

  it('rejected Paste does not consume IDs or advance the series', () => {
    const layout = fixture(1)
    const session = createLifecycleSession(layout)
    setClipboardPayload(session, copyKeysPayload(layout, ['key-1']))
    const invalid = { ...layout, editor: { ...layout.editor, gridSpacing: { x: Infinity, y: 1 } } }
    const result = paste(invalid, session)
    expect(result.status).toBe('rejected')
    expect(Object.hasOwn(session, 'pasteStep')).toBe(false)
    expect(session.pasteCount).toBe(0)
    expect(session.ids.issuedKeyIds.has('key-2')).toBe(false)
    const valid = paste(layout, session)
    expect(valid.layout.keys.at(-1)?.id).toBe('key-2')
    expect(session.clipboard?.boundsWidth).toBeCloseTo(1)
  })

  it('keeps dangling references after source Group/Tag deletion without resurrecting them', () => {
    const layout = fixture(1)
    layout.keys[0].tagIds.push('tag-1', 'missing')
    const session = createLifecycleSession(layout)
    setClipboardPayload(session, copyKeysPayload(layout, ['key-1']))
    const result = paste({ ...layout, groups: [], tags: [], keys: [] }, session)
    expect(result.status).toBe('committed')
    expect(result.layout.keys[0].groupId).toBe('group-7')
    expect(result.layout.keys[0].tagIds).toEqual(['tag-1', 'tag-1', 'missing'])
    expect(result.layout.groups).toEqual([])
    expect(result.layout.tags).toEqual([])
    expect(result.issues.filter(issue => issue.severity === 'error')).toEqual([])
  })

  it('Group Paste uses snapshot after source deletion, and empty Group Paste is one entry', () => {
    const layout = fixture(0)
    const session = createLifecycleSession(layout)
    setClipboardPayload(session, copyGroupPayload(layout, 'group-7'))
    layout.groups = []
    const result = paste(layout, session)
    expect(result.layout.groups).toEqual([{ id: 'group-8', name: ' Raw Name  (copy)', color: '#C9B5DD' }])
    expect(result.layout.keys).toEqual([])
    expect(result.history.past).toHaveLength(1)
    expect(session.pasteCount).toBe(1)
  })

  it('clears only on explicit Document replacement and isolates Editor instances', () => {
    const layout = fixture()
    const a = createLifecycleSession(layout)
    const b = createLifecycleSession(layout)
    setClipboardPayload(a, copyKeysPayload(layout, ['key-1']))
    const result = paste(layout, a)
    observeLifecycleIds(a.ids, result.layout)
    expect(a.clipboard).toBeDefined()
    expect(b.clipboard).toBeUndefined()
    expect(b.ids.issuedKeyIds.has('key-4')).toBe(false)
    const replacement = createDefaultLayout({ name: 'Replacement' })
    resetLifecycleSession(a, replacement)
    expect(a.clipboard).toBeUndefined()
    expect(a.pasteCount).toBe(0)
    expect(Object.hasOwn(a, 'pasteStep')).toBe(false)
    expect(reserveLifecycleIds(replacement, a.ids, { keys: 1, groups: 1 })).toEqual({ keyIds: ['key-1'], partIds: [], groupIds: ['group-1'] })
  })
})

describe('Delete, session IDs, atomic History and Selection', () => {
  it.each([1, 2, 3])('deletes %s selected keys as one entry without collecting Groups or Tags', count => {
    const layout = fixture()
    const ids = layout.keys.slice(0, count).map(key => key.id)
    const result = commitDocument(layout, createHistory(), deleteKeys(ids))
    expect(result.status).toBe('committed')
    expect(result.layout.keys).toEqual(layout.keys.slice(count))
    expect(result.layout.groups).toEqual(layout.groups)
    expect(result.layout.tags).toEqual(layout.tags)
    expect(result.history.past).toHaveLength(1)
    const undone = undoDocument(result.history, result.layout)
    expect(undone.layout).toEqual(layout)
    expect(redoDocument(undone.history, undone.layout).layout).toEqual(result.layout)
  })

  it('reconciles current Selection after deletion and does not restore it during Undo or Redo', () => {
    const layout = fixture()
    const selected = { selectedKeyIds: ['key-1', 'key-2', 'key-3'], activeKeyId: 'key-2' }
    const result = commitDocument(layout, createHistory(), deleteKeys(['key-2']))
    const after = reconcileSelection(result.layout.keys, selected)
    expect(after).toEqual({ selectedKeyIds: ['key-1', 'key-3'], activeKeyId: 'key-1' })
    const undone = undoDocument(result.history, result.layout)
    expect(reconcileSelection(undone.layout.keys, after)).toEqual(after)
    const redone = redoDocument(undone.history, undone.layout)
    expect(reconcileSelection(redone.layout.keys, after)).toEqual(after)
    expect(reconcileSelection([], after)).toEqual({ selectedKeyIds: [] })
  })

  it('does not reselect added keys when Redo restores them', () => {
    const layout = fixture(1)
    const result = duplicate(layout)
    const selection = selectKeys(result.layout.keys, ['key-2'])
    const undone = undoDocument(result.history, result.layout)
    const after = reconcileSelection(undone.layout.keys, selection)
    expect(after).toEqual({ selectedKeyIds: [] })
    const redone = redoDocument(undone.history, undone.layout)
    expect(reconcileSelection(redone.layout.keys, after)).toEqual(after)
  })

  it.each([{ ids: [] }, { ids: ['dead'] }])('keeps History, hints and redo for a Delete no-op %j', ({ ids }) => {
    const layout = fixture()
    layout.tomlRunHints = [{ keyIds: ['key-1', 'key-2', 'key-3'], direction: 'row', sourceOrder: 0 }]
    const changed = duplicate(layout)
    const undone = undoDocument(changed.history, changed.layout)
    const result = commitDocument(undone.layout, undone.history, deleteKeys(ids))
    expect(result.status).toBe('noop')
    expect(result.history).toBe(undone.history)
    expect(result.layout).toBe(undone.layout)
    expect(result.layout.tomlRunHints).toEqual(layout.tomlRunHints)
  })

  it('reservations do not issue IDs until accepted; abandoned candidates consume nothing', () => {
    const layout = fixture()
    const session = createLifecycleSession(layout)
    const a = reserveLifecycleIds(layout, session.ids, { keys: 3, groups: 2 })
    expect(a).toEqual({ keyIds: ['key-4', 'key-5', 'key-6'], partIds: [], groupIds: ['group-8', 'group-9'] })
    expect(reserveLifecycleIds(layout, session.ids, { keys: 3, groups: 2 })).toEqual(a)
    acceptLifecycleIds(session.ids, a)
    expect(reserveLifecycleIds(layout, session.ids, { keys: 1, groups: 1 })).toEqual({ keyIds: ['key-7'], partIds: [], groupIds: ['group-10'] })
  })

  it('does not reuse maximum IDs after deletion, Add Undo or Group Undo', () => {
    const layout = fixture(1)
    layout.keys[0] = { ...layout.keys[0], id: 'key-10' }
    const session = createLifecycleSession(layout)
    const deleted = commitDocument(layout, createHistory(), deleteKeys(['key-10']))
    const prepared = prepareAddKey(deleted.layout, session.ids, { position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
    expect(prepared.addedKeyIds).toEqual(['key-11'])
    const added = commit(deleted.layout, session, prepared, deleted.history)
    const undone = undoDocument(added.history, added.layout)
    expect(prepareAddKey(undone.layout, session.ids, { position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } }).addedKeyIds).toEqual(['key-12'])
    const group = prepareDuplicatePayload(undone.layout, session.ids, copyGroupPayload(undone.layout, 'group-7')!)!
    const copied = commit(undone.layout, session, group, undone.history)
    const groupUndo = undoDocument(copied.history, copied.layout)
    expect(prepareDuplicatePayload(groupUndo.layout, session.ids, copyGroupPayload(groupUndo.layout, 'group-7')!)!.addedGroupId).toBe('group-9')
  })

  it('does not reuse Paste IDs after Undo and Redo restores identical snapshot IDs/attributes/order', () => {
    const layout = fixture()
    const session = createLifecycleSession(layout)
    setClipboardPayload(session, copyKeysPayload(layout, layout.keys.map(key => key.id)))
    const pasted = paste(layout, session)
    const undone = undoDocument(pasted.history, pasted.layout)
    const redone = redoDocument(undone.history, undone.layout)
    expect(redone.layout).toEqual(pasted.layout)
    expect(preparePaste(undone.layout, session)?.addedKeyIds).toEqual(['key-7', 'key-8', 'key-9'])
    expect(session.pasteCount).toBe(1)
  })

  it('observes IDs from ordinary document commands and uses existing exact suffix parsing', () => {
    const layout = fixture(0)
    const session = createLifecycleSession(layout)
    const current = fixture(1)
    current.keys[0] = { ...current.keys[0], id: 'key-9007199254740993' }
    current.groups.push(createDefaultGroup('group-9007199254740993', 'large'), createDefaultGroup('group-999999999999999999999\n', 'ignored'))
    observeLifecycleIds(session.ids, current)
    expect(reserveLifecycleIds(layout, session.ids, { keys: 1, groups: 1 })).toEqual({
      keyIds: ['key-9007199254740994'], partIds: [], groupIds: ['group-9007199254740994'],
    })
  })

  it('rejects a whole Group+Keys candidate atomically, preserving redo and ID reservations', () => {
    const layout = fixture()
    const session = createLifecycleSession(layout)
    const changed = duplicate(layout, session)
    const undone = undoDocument(changed.history, changed.layout)
    const invalidSource = structuredClone(layout)
    invalidSource.keys[1].legend.defaultSize = Infinity
    const prepared = prepareDuplicatePayload(undone.layout, session.ids, copyGroupPayload(invalidSource, 'group-7')!)!
    const result = commit(undone.layout, session, prepared, undone.history)
    expect(result.status).toBe('rejected')
    expect(result.layout).toBe(undone.layout)
    expect(result.history).toBe(undone.history)
    expect(result.layout.groups).toEqual(layout.groups)
    expect(session.ids.issuedGroupIds.has('group-8')).toBe(false)
    expect(session.ids.issuedKeyIds.has('key-7')).toBe(false)
  })

  it('does not share mutable nested objects among source, current document, payload and History', () => {
    const layout = fixture(1)
    const session = createLifecycleSession(layout)
    setClipboardPayload(session, copyKeysPayload(layout, ['key-1']))
    const copied = paste(layout, session)
    const entry = copied.history.past[0]
    if (entry.kind !== 'document') throw new Error('Expected full Document history')
    copied.layout.keys[0].legend.text.center = 'current original'
    copied.layout.keys[1].shape.primary.width = 5
    copied.layout.keys[1].tagIds.push('extra')
    expect(layout.keys[0].legend.text).toEqual({})
    expect(session.clipboard?.keys[0].shape.primary.width).toBe(1)
    expect(entry.beforeLayout).toEqual(layout)
    expect(entry.afterLayout.keys[1].shape.primary.width).toBe(1)
    expect(entry.afterLayout.keys[1].tagIds).toEqual(['tag-1'])
    expect(Object.isFrozen(entry.afterLayout.keys[1].legend)).toBe(true)
  })
})
