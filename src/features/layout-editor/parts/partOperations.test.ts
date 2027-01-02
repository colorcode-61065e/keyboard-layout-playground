import { describe, expect, it } from 'vitest'
import { commitDocument } from '../../../core/editor/documentTransaction'
import type { DocumentOperation } from '../../../core/editor/documentTransaction'
import { beginGesture, commitGesture } from '../../../core/editor/gesture'
import type { GestureCommitResult } from '../../../core/editor/gesture'
import { createHistory, redoDocument, undoDocument } from '../../../core/editor/history'
import { hitTestEditor } from '../../../core/editor/hitTest'
import { selectMarquee } from '../../../core/editor/marqueeSelection'
import { commitKeyProperties } from '../../../core/editor/propertyTransaction'
import { selectKeys } from '../../../core/editor/selectionState'
import { computeSelectionBounds, keyWorldBounds } from '../../../core/geometry/selection'
import { createDefaultEncoder, createDefaultGroup, createDefaultKey, createDefaultLayout, createDefaultTag } from '../../../core/model/defaults'
import { layoutItems, PART_LAYERS } from '../../../core/model/items'
import type { KeyboardLayout } from '../../../core/model/layout'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { createNumericRotationCommit } from '../controls/numericRotation'
import { assignGroup, deleteGroup, deleteTag, setTagMembership } from '../entities/entityOperations'
import { setDiameter, setPush } from '../inspector/partPropertyOperations'
import { copyKeysPayload, deleteKeys, prepareAddPart } from '../lifecycle/lifecycleCommands'
import { acceptPaste, createLifecycleSession, preparePaste, setClipboardPayload } from '../lifecycle/lifecycleSession'
import { applyGeometryCommit } from '../move/document'

/** Two keys with a knob between them, all in a group and with a tag. */
function fixture(): KeyboardLayout {
  const layout = createDefaultLayout({ name: '' })
  layout.groups = [createDefaultGroup('group-1', 'G')]
  layout.tags = [createDefaultTag('tag-1', 'T')]
  const member = { groupId: 'group-1', tagIds: ['tag-1'] }
  layout.keys = [0, 2].map((x, index) => ({ ...createDefaultKey({ id: `key-${index + 1}`, position: { x, y: 0 }, primary: { width: 1, height: 1 } }), ...member }))
  layout.parts = [{ ...createDefaultEncoder({ id: 'encoder-1', position: { x: 1, y: 0 } }), ...member }]
  return layout
}
const ALL = ['key-1', 'key-2', 'encoder-1']
const places = (layout: KeyboardLayout) => layoutItems(layout).map(item => [item.id, item.position.x, item.position.y, item.rotation])
function committed(layout: KeyboardLayout, operation: DocumentOperation) {
  const result = commitDocument(layout, createHistory(), operation)
  expect(result.status).toBe('committed')
  return result
}
/** One step back and one forward give exactly the layouts before and after. */
function undoable(before: KeyboardLayout, after: { readonly layout: KeyboardLayout; readonly history: ReturnType<typeof createHistory> }) {
  expect(after.history.past).toHaveLength(1)
  const undone = undoDocument(after.history, after.layout)
  expect([undone.layout.keys, undone.layout.parts, undone.layout.groups, undone.layout.tags]).toEqual([before.keys, before.parts, before.groups, before.tags])
  const redone = redoDocument(undone.history, undone.layout)
  expect([redone.layout.keys, redone.layout.parts]).toEqual([after.layout.keys, after.layout.parts])
}
function geometry(layout: KeyboardLayout, commit: GestureCommitResult) {
  const result = applyGeometryCommit(layout, createHistory(), commit)
  undoable(layout, result)
  return result.layout
}

describe('keys and knobs together', () => {
  it('are all selected by a marquee, in the order they are drawn', () => {
    const layout = fixture(), items = layoutItems(layout)
    expect(items.map(item => item.id)).toEqual(ALL)
    expect(selectMarquee(items, selectKeys(items, []), { minX: -1, minY: -1, maxX: 4, maxY: 2 }, false).selectedKeyIds).toEqual(ALL)
  })
  it('move by the same amount, led by a knob or by a key', () => {
    for (const anchorKeyId of ['encoder-1', 'key-1']) {
      const layout = fixture(), before = JSON.stringify(layout)
      const drag = beginGesture(layoutItems(layout), ALL, 1, { x: 1.5, y: .5 }, { kind: 'move', snapMode: 'grid', gridSpacing: { x: .25, y: .25 }, anchorKeyId })
      expect(places(geometry(layout, commitGesture(drag, { x: 2.6, y: 2.45 })))).toEqual([['key-1', 1, 2, 0], ['key-2', 3, 2, 0], ['encoder-1', 2, 2, 0]])
      expect(JSON.stringify(layout)).toBe(before)
    }
  })
  it('snap by the footprint of a knob and not by its circle', () => {
    const layout = { ...fixture(), keys: [] }
    layout.parts[0].circle.diameter = 1.7
    const drag = beginGesture(layoutItems(layout), ['encoder-1'], 1, { x: 1.5, y: .5 }, { kind: 'move', snapMode: 'grid', gridSpacing: { x: .25, y: .25 }, anchorKeyId: 'encoder-1' })
    expect(places(geometry(layout, commitGesture(drag, { x: 1.79, y: .5 })))).toEqual([['encoder-1', 1.25, 0, 0]])
  })
  it('turn around one pivot', () => {
    const layout = fixture()
    const turned = geometry(layout, createNumericRotationCommit(layout, ALL, 'rotate-selection', 'center', 90))
    const bounds = computeSelectionBounds(layoutItems(turned))!
    expect([bounds.minX, bounds.minY, bounds.maxX, bounds.maxY].map(value => +value.toFixed(9))).toEqual([1, -1, 2, 2])
    expect(turned.parts[0]).toMatchObject({ rotation: 90, circle: layout.parts[0].circle })
    const knob = keyWorldBounds(turned.parts[0])
    expect([(knob.minX + knob.maxX) / 2, (knob.minY + knob.maxY) / 2].map(value => +value.toFixed(9))).toEqual([1.5, .5])
  })
  it('are copied and pasted with new IDs', () => {
    const layout = fixture(), session = createLifecycleSession(layout)
    expect(setClipboardPayload(session, copyKeysPayload(layout, ALL))).toBe(true)
    const pasted = preparePaste(layout, session)!, result = committed(layout, pasted.operation)
    acceptPaste(session, pasted)
    undoable(layout, result)
    expect(result.layout.keys.map(key => key.id)).toEqual(['key-1', 'key-2', 'key-3', 'key-4'])
    expect(result.layout.parts.map(part => part.id)).toEqual(['encoder-1', 'encoder-2'])
    expect([...pasted.addedKeyIds].sort()).toEqual(['encoder-2', 'key-3', 'key-4'])
    const [source, copy] = result.layout.parts, [from, , to] = result.layout.keys
    expect(copy.position.x - source.position.x).toBeCloseTo(to.position.x - from.position.x, 12)
    expect({ ...copy, id: '', position: 0 }).toEqual({ ...source, id: '', position: 0 })
    expect(validateKeyboardLayout(result.layout)).toEqual([])
  })
  it('are deleted together', () => {
    const layout = fixture(), result = committed(layout, deleteKeys(ALL))
    expect([result.layout.keys, result.layout.parts]).toEqual([[], []])
    undoable(layout, result)
  })
  it('join and leave a group and a tag together', () => {
    const layout = fixture()
    for (const operation of [assignGroup(ALL, undefined), setTagMembership(ALL, 'tag-1', false)]) undoable(layout, committed(layout, operation))
    const left = committed(committed(layout, assignGroup(ALL, undefined)).layout, setTagMembership(ALL, 'tag-1', false)).layout
    expect(layoutItems(left).map(item => [item.groupId, item.tagIds])).toEqual(ALL.map(() => [undefined, []]))
    const joined = committed(committed(left, assignGroup(ALL, 'group-1')).layout, setTagMembership(ALL, 'tag-1', true)).layout
    expect(joined.parts).toEqual(layout.parts)
  })
  it('lose a group or a tag that is deleted, and go with a group deleted with its members', () => {
    const layout = fixture()
    const ungrouped = committed(layout, deleteGroup('group-1', false)), untagged = committed(layout, deleteTag('tag-1')), gone = committed(layout, deleteGroup('group-1', true))
    expect(ungrouped.layout.parts[0]).not.toHaveProperty('groupId')
    expect(untagged.layout.parts[0].tagIds).toEqual([])
    expect([gone.layout.keys, gone.layout.parts]).toEqual([[], []])
    for (const result of [ungrouped, untagged, gone]) { undoable(layout, result); expect(validateKeyboardLayout(result.layout)).toEqual([]) }
  })
})

describe('what is for one of the two only', () => {
  it('an edit of keys leaves the knobs as they are, and one of knobs the keys', () => {
    const layout = fixture()
    const keys = commitKeyProperties(layout, createHistory(), layout.keys.map(key => ({ keyId: key.id, update: item => ({ ...item, switchMount: 'alps' as const }) })))
    expect(keys.status).toBe('committed')
    expect(keys.layout.parts).toBe(layout.parts)
    const knobs = committed(committed(layout, setDiameter(['encoder-1'], 2)).layout, setPush(['encoder-1'], true)).layout
    expect(knobs.parts[0]).toMatchObject({ circle: { diameter: 2 }, push: true })
    expect(knobs.keys).toEqual(layout.keys)
  })
  it('a new knob gets an ID of its own and the defaults', () => {
    const layout = fixture(), { operation, addedKeyIds } = prepareAddPart(layout, createLifecycleSession(layout).ids, 'encoder', { x: 5, y: 5 })
    const added = committed(layout, operation).layout
    expect(addedKeyIds).toEqual(['encoder-2'])
    expect(added.parts[1]).toEqual(createDefaultEncoder({ id: 'encoder-2', position: { x: 5, y: 5 } }))
    expect(added.keys).toEqual(layout.keys)
  })
  it.each([['diameter', { circle: { diameter: 0 } }], ['diameter', { circle: { diameter: -1 } }], ['width', { shape: { primary: { width: 0, height: 1 }, stepped: false } }]])(
    'refuses a %s that is not above 0', (_, change) => {
      const layout = fixture()
      layout.parts = [{ ...layout.parts[0], ...change }]
      expect(validateKeyboardLayout(layout).map(issue => issue.severity)).toContain('error')
    })
  it('refuses an ID that a key has', () => {
    const layout = fixture()
    layout.parts = [{ ...layout.parts[0], id: 'key-1' }]
    expect(validateKeyboardLayout(layout).map(issue => issue.severity)).toContain('error')
  })
})

describe('the frame and the order', () => {
  it('a knob wider than its footprint is framed by the larger of the two on each axis, and is hit on both', () => {
    const layout = fixture(), [knob] = layout.parts
    knob.shape.primary = { width: 3, height: 1 }
    knob.circle.diameter = 2
    expect(keyWorldBounds(knob)).toEqual({ minX: 1, minY: -.5, maxX: 4, maxY: 1.5 })
    const hit = (x: number, y: number) => hitTestEditor([knob], [], { x, y }).type
    expect([hit(2.5, -.4), hit(1.1, .1), hit(1.1, -.4)]).toEqual(['key', 'key', 'background'])
  })
  it('a part is under or over the keys as its kind says, drawn and hit alike', () => {
    const layout = fixture()
    layout.parts[0].position.x = .5
    expect(PART_LAYERS).toEqual({ encoder: 'above-keys' })
    const hit = (items: ReturnType<typeof layoutItems>) => hitTestEditor(items, [], { x: .8, y: .5 })
    expect(hit(layoutItems(layout))).toEqual({ type: 'key', keyId: 'encoder-1' })
    const below = layoutItems(layout, { encoder: 'below-keys' })
    expect(below.map(item => item.id)).toEqual(['encoder-1', 'key-1', 'key-2'])
    expect(hit(below)).toEqual({ type: 'key', keyId: 'key-1' })
  })
})
