import { describe, expect, it } from 'vitest'
import { commitDocument } from '../../../core/editor/documentTransaction'
import { createHistory, redoDocument, undoDocument } from '../../../core/editor/history'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import { createDefaultGroup, createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { Key, KeyboardLayout } from '../../../core/model/layout'
import { copyGroupPayload, copyKeysPayload, prepareDuplicatePayload } from './lifecycleCommands'
import { acceptLifecycleIds, acceptPaste, createLifecycleSession, preparePaste, setClipboardPayload } from './lifecycleSession'

function layoutOf(keys: Key[]): KeyboardLayout {
  return { ...createDefaultLayout({ name: 'World width offset' }), keys }
}
function key(id = 'key-1', x = 0, y = 0, width = 1, height = 1): Key {
  return createDefaultKey({ id, position: { x, y }, primary: { width, height } })
}
function duplicate(layout: KeyboardLayout, ids = layout.keys.map(value => value.id)) {
  const session = createLifecycleSession(layout)
  const payload = copyKeysPayload(layout, ids)!
  const prepared = prepareDuplicatePayload(layout, session.ids, payload)!
  const result = commitDocument(layout, createHistory(), prepared.operation)
  if (result.status === 'committed') acceptLifecycleIds(session.ids, prepared.reservation)
  return { ...result, payload, session }
}

describe('Formal World AABB width duplicate offset', () => {
  it.each([.84, .89, 1, 1.25, 6.25, 7])('moves a %su Key exactly one width to the right with no Y offset', width => {
    const layout = layoutOf([key('key-1', 0, -2.125, width)])
    const result = duplicate(layout)
    expect(result.payload.boundsWidth).toBe(width)
    expect(result.layout.keys[1].position).toEqual({ x: width, y: -2.125 })
    expect(result.history.past).toHaveLength(1)
  })

  it('uses whole selected width including gaps and negative coordinates, preserving model order', () => {
    const layout = layoutOf([key('key-1', -3.25, -5.875, 2), key('key-2', 100, 5), key('key-3', 5.75, -.125, 1.5)])
    const result = duplicate(layout, ['key-3', 'key-1'])
    expect(result.payload.boundsWidth).toBe(10.5)
    expect(result.layout.keys.slice(3).map(value => value.position)).toEqual([
      { x: 7.25, y: -5.875 }, { x: 16.25, y: -.125 },
    ])
    expect(result.layout.keys[4].position.x - result.layout.keys[3].position.x).toBe(9)
  })

  it.each([30, 90, 137, 270])('uses rotated world width for %s degrees rather than Primary width', rotation => {
    const source = { ...key('key-1', -2.5, 3.125, 2.75, 1.25), rotation }
    const result = duplicate(layoutOf([source]))
    const radians = rotation * Math.PI / 180
    const expectedWidth = Math.abs(2.75 * Math.cos(radians)) + Math.abs(1.25 * Math.sin(radians))
    expect(result.payload.boundsWidth).toBeCloseTo(expectedWidth, 12)
    expect(result.layout.keys[1].position).toEqual({ x: source.position.x + result.payload.boundsWidth!, y: source.position.y })
    expect(result.layout.keys[1].rotation).toBe(rotation)
    const originalBounds = computeSelectionBounds([source])!
    const copiedBounds = computeSelectionBounds([result.layout.keys[1]])!
    expect(copiedBounds.minX).toBeCloseTo(originalBounds.maxX, 12)
  })

  it.each([false, true])('includes Secondary extent with stepped=%s', stepped => {
    const source = { ...key(), shape: { primary: { width: 1.25, height: 2 },
      secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }, stepped } }
    const result = duplicate(layoutOf([source]))
    expect(result.payload.boundsWidth).toBe(1.5)
    expect(result.layout.keys[1].position).toEqual({ x: 1.5, y: 0 })
    expect(result.layout.keys[1].shape).toEqual(source.shape)
  })

  it('uses rotated Secondary world extent, excluding Group and Legend visual decoration', () => {
    const source: Key = { ...key(), rotation: 90, shape: { primary: { width: 1, height: 1 },
      secondary: { offsetX: -2, offsetY: -1.5, width: 4, height: 4.5 }, stepped: true },
      groupId: 'group-1', legend: { text: { center: 'A very long visual legend beyond the key' }, sizes: {}, colors: {}, defaultSize: 9 } }
    const layout = layoutOf([source])
    layout.groups = [createDefaultGroup('group-1', 'A very long Group name')]
    const result = duplicate(layout)
    expect(result.payload.boundsWidth).toBeCloseTo(4.5, 12)
    expect(result.layout.keys[1].position.y).toBe(0)
    layout.editor.showGroups = false
    layout.keys[0].legend.text.center = ''
    expect(duplicate(layout).payload.boundsWidth).toBe(result.payload.boundsWidth)
  })

  it.each(['grid', 'relative-grid', 'free'] as const)('does not snap the offset in %s mode or use display/Grid values', snapMode => {
    const layout = layoutOf([key('key-1', .375, -2.125, 1.13)])
    layout.editor.snapMode = snapMode
    layout.editor.gridSpacing = { x: .125, y: .05 }
    const first = duplicate(layout)
    layout.editor.gridSpacing = { x: 18 / 19.05, y: 17 / 19.05 }
    layout.editor.measurementUnit = 'mm'
    const second = duplicate(layout)
    expect(second.layout.keys[1].position).toEqual(first.layout.keys[1].position)
    expect(second.layout.keys[1].position).toEqual({ x: 1.505, y: -2.125 })
    expect(second.layout.keys[1].shape.primary.width).toBe(1.13)
  })

  it('uses all Group members for the width and keeps Group+keys atomic through Undo/Redo', () => {
    const layout = layoutOf([key('key-1', -2.25, 0), key('key-2', 4.25, 3, 1.75)])
    layout.groups = [createDefaultGroup('group-1', 'Cluster')]
    layout.keys.forEach(value => { value.groupId = 'group-1' })
    const session = createLifecycleSession(layout)
    const payload = copyGroupPayload(layout, 'group-1')!
    expect(payload.boundsWidth).toBe(8.25)
    const prepared = prepareDuplicatePayload(layout, session.ids, payload)!
    const result = commitDocument(layout, createHistory(), prepared.operation)
    expect(result.layout.keys.slice(2).map(value => value.position)).toEqual([{ x: 6, y: 0 }, { x: 12.5, y: 3 }])
    expect(result.layout.keys.slice(2).every(value => value.groupId === prepared.addedGroupId)).toBe(true)
    expect(result.history.past).toHaveLength(1)
    const undone = undoDocument(result.history, result.layout)
    expect(undone.layout).toEqual(layout)
    expect(redoDocument(undone.history, undone.layout).layout).toEqual(result.layout)
  })
})

describe('Copied width is the immutable Paste series step', () => {
  it('uses Copy-time bounds even after source Geometry, Grid, display and pasted-key changes', () => {
    const original = layoutOf([key('key-1', 2, -1, 1.25)])
    const session = createLifecycleSession(original)
    setClipboardPayload(session, copyKeysPayload(original, ['key-1']))
    const snapshot = session.clipboard
    original.keys[0].shape.primary.width = 9
    original.keys[0].position.x = 100
    original.editor.gridSpacing = { x: 1.7, y: 2.2 }
    original.editor.snapMode = 'relative-grid'
    original.editor.measurementUnit = 'mm'
    let layout = original
    let history = createHistory()
    for (let number = 1; number <= 3; number++) {
      const prepared = preparePaste(layout, session)!
      const result = commitDocument(layout, history, prepared.operation)
      expect(result.status).toBe('committed')
      expect(result.layout.keys.at(-1)?.position).toEqual({ x: 2 + number * 1.25, y: -1 })
      expect(result.layout.keys.at(-1)?.shape.primary.width).toBe(1.25)
      acceptPaste(session, prepared)
      layout = result.layout
      history = result.history
      layout.keys.at(-1)!.shape.primary.width = 50
      layout.keys.at(-1)!.position.x = -100
    }
    expect(session.clipboard).toBe(snapshot)
    expect(session.clipboard?.boundsWidth).toBe(1.25)
    expect(history.past).toHaveLength(3)
    expect(session.pasteCount).toBe(3)
  })

  it('retains no bounds for empty Groups while Duplicate and repeated Paste remain valid', () => {
    const layout = layoutOf([])
    layout.groups = [createDefaultGroup('group-1', 'Empty')]
    const session = createLifecycleSession(layout)
    const payload = copyGroupPayload(layout, 'group-1')!
    expect(payload.boundsWidth).toBeUndefined()
    expect(prepareDuplicatePayload(layout, session.ids, payload)).toBeDefined()
    setClipboardPayload(session, payload)
    const prepared = preparePaste(layout, session)!
    const result = commitDocument(layout, createHistory(), prepared.operation)
    expect(result.status).toBe('committed')
    expect(result.layout.groups).toHaveLength(2)
    expect(result.layout.keys).toEqual([])
    expect(result.history.past).toHaveLength(1)
    acceptPaste(session, prepared)
    expect(preparePaste(result.layout, session)?.pasteNumber).toBe(2)
  })

  it.each([NaN, Infinity, -Infinity])('rejects a nonfinite World bounds value %s without reserving IDs or advancing Paste', value => {
    const layout = layoutOf([key()])
    const session = createLifecycleSession(layout)
    const invalid = layoutOf([{ ...layout.keys[0], position: { x: value, y: 0 } }])
    const payload = copyKeysPayload(invalid, ['key-1'])!
    const before = structuredClone(layout)
    expect(prepareDuplicatePayload(layout, session.ids, payload)).toBeUndefined()
    setClipboardPayload(session, payload)
    expect(preparePaste(layout, session)).toBeUndefined()
    expect(session.pasteCount).toBe(0)
    expect([...session.ids.issuedKeyIds]).toEqual(['key-1'])
    expect(layout).toEqual(before)
  })

  it.each([0, -1, Infinity, NaN])('rejects an invalid snapshot width %s while retaining the redo branch', width => {
    const layout = layoutOf([key()])
    const changed = duplicate(layout)
    const undone = undoDocument(changed.history, changed.layout)
    const session = createLifecycleSession(layout)
    const payload = { ...copyKeysPayload(layout, ['key-1'])!, boundsWidth: width }
    setClipboardPayload(session, payload)
    expect(prepareDuplicatePayload(undone.layout, session.ids, payload)).toBeUndefined()
    expect(preparePaste(undone.layout, session)).toBeUndefined()
    expect(undone.history.future).toHaveLength(1)
    expect(session.pasteCount).toBe(0)
    expect([...session.ids.issuedKeyIds]).toEqual(['key-1'])
  })

  it('safely rejects width collapse from finite coordinates and multiplication overflow', () => {
    const layout = layoutOf([key('key-1', 2 ** 54, 0, 1)])
    const session = createLifecycleSession(layout)
    const payload = copyKeysPayload(layout, ['key-1'])!
    expect(payload.boundsWidth).toBe(0)
    expect(prepareDuplicatePayload(layout, session.ids, payload)).toBeUndefined()
    const huge = layoutOf([key('key-2', 0, 0, Number.MAX_VALUE)])
    const hugePayload = copyKeysPayload(huge, ['key-2'])!
    expect(hugePayload.boundsWidth).toBe(Number.MAX_VALUE)
    expect(prepareDuplicatePayload(huge, session.ids, hugePayload, 2)).toBeUndefined()
    expect([...session.ids.issuedKeyIds]).toEqual(['key-1'])
  })
})
