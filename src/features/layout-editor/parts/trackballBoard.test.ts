import { describe, expect, it } from 'vitest'
import { readEditorSessionRecovery, writeEditorSessionRecovery } from '../../../app/editorSessionRecovery'
import { commitDocument } from '../../../core/editor/documentTransaction'
import type { DocumentOperation } from '../../../core/editor/documentTransaction'
import { beginGesture, commitGesture } from '../../../core/editor/gesture'
import { createHistory, redoDocument, undoDocument } from '../../../core/editor/history'
import { hitTestEditor } from '../../../core/editor/hitTest'
import { selectMarquee } from '../../../core/editor/marqueeSelection'
import { selectKeys } from '../../../core/editor/selectionState'
import { keyWorldBounds } from '../../../core/geometry/selection'
import { createDefaultEncoder, createDefaultKey, createDefaultLayout, createDefaultPart } from '../../../core/model/defaults'
import { layoutHitOrder, layoutItems } from '../../../core/model/items'
import type { Board, KeyboardLayout, LayoutPart, PartKind, Trackball } from '../../../core/model/layout'
import { BOARD_TYPES, trackballHasBase } from '../../../core/model/partSizes'
import { caseShapes } from '../../../core/rendering/caseVisual'
import { computePartVisuals } from '../../../core/rendering/partVisual'
import { mmToU } from '../../../core/units/measurement'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { createNumericRotationCommit } from '../controls/numericRotation'
import { fitBaseToBall, setBallOffset, setBaseColor, setBoardLabel, setBoardType, setDiameter, setFootprint, setGuideBase, setPartRotation } from '../inspector/partPropertyOperations'
import { copyKeysPayload, deleteKeys, prepareAddPart } from '../lifecycle/lifecycleCommands'
import { acceptPaste, createLifecycleSession, preparePaste, setClipboardPayload } from '../lifecycle/lifecycleSession'
import { applyGeometryCommit } from '../move/document'

const key = (id: string, x: number, y: number) => createDefaultKey({ id, position: { x, y }, primary: { width: 1, height: 1 } })
const part = <K extends PartKind>(kind: K, x = 0, y = 0) => createDefaultPart(kind, { id: `${kind}-1`, position: { x, y } }) as Extract<LayoutPart, { kind: K }>
const layoutOf = (parts: LayoutPart[], keys = [key('key-1', 0, 0)]): KeyboardLayout => ({ ...createDefaultLayout({ name: '' }), keys, parts })
const apply = (layout: KeyboardLayout, operation: DocumentOperation) => {
  const result = commitDocument(layout, createHistory(), operation)
  expect(result.status).toBe('committed')
  const undone = undoDocument(result.history, result.layout), redone = redoDocument(undone.history, undone.layout)
  expect([undone.layout.parts, redone.layout.parts]).toEqual([layout.parts, result.layout.parts])
  return result.layout
}
const close = (bounds: object) => Object.fromEntries(Object.entries(bounds).map(([name, value]) => [name, +(value as number).toFixed(9)]))

describe('the frame', () => {
  it('holds the base and a ball that sticks out of it, and no more', () => {
    const ball = part('trackball')
    ball.shape.primary = { width: 2, height: 1 }
    ball.circle = { diameter: 1, offset: { x: 0, y: .25 } }
    expect(close(keyWorldBounds(ball))).toEqual({ minX: 0, minY: 0, maxX: 2, maxY: 1.25 })
    expect(close(keyWorldBounds({ ...ball, rotation: 90 }))).toEqual({ minX: -1.25, minY: 0, maxX: 0, maxY: 2 })
    const [shape] = caseShapes(layoutOf([ball], []), { range: 'auto', tagIds: [] }), points = shape.flat()
    expect(close({ x: Math.max(...points.map(p => p.x)), y: Math.max(...points.map(p => p.y)) })).toEqual({ x: 2, y: 1.25 })
  })
  it('of a board is its size', () => {
    expect(close(keyWorldBounds(part('board')))).toEqual({ minX: 0, minY: 0, maxX: +mmToU(18).toFixed(9), maxY: +mmToU(33).toFixed(9) })
  })
  it('snaps by the base and not by the ball', () => {
    const ball = part('trackball')
    ball.shape.primary = { width: 1, height: 1 }
    const drag = beginGesture(layoutItems(layoutOf([ball])), ['trackball-1'], 1, { x: .5, y: .5 }, { kind: 'move', snapMode: 'grid', gridSpacing: { x: .25, y: .25 }, anchorKeyId: 'trackball-1' })
    expect(applyGeometryCommit(layoutOf([ball]), createHistory(), commitGesture(drag, { x: 1.55, y: .5 })).layout.parts[0].position).toEqual({ x: 1, y: 0 })
  })
  it('turns the offset of the ball with the base', () => {
    const ball = { ...part('trackball', 3, 1), rotation: 90 }
    ball.shape.primary = { width: 2, height: 1 }
    ball.circle = { diameter: 1, offset: { x: 0, y: .25 } }
    const round = computePartVisuals(ball, 'drawn', '#FFFFFF').find(visual => visual.shape === 'round')!
    // From the corner: 1 right and .75 down becomes .75 left and 1 down.
    expect(round.shape === 'round' && close(round.center)).toEqual({ x: 2.25, y: 2 })
  })
})

describe('the layers', () => {
  const hit = (layout: KeyboardLayout, x: number, y: number) => hitTestEditor(layoutHitOrder(layout), [], { x, y })
  it('have the base under the keys and the ball over them, drawn and hit alike', () => {
    const layout = layoutOf([part('trackball')]) // A base of 2.5u with a ball in the middle, and a key in its corner.
    layout.keys.push(key('key-2', 1, 1))
    const visuals = computePartVisuals(layout.parts[0], 'drawn', '#FFFFFF')
    expect(visuals.map(visual => [visual.shape, visual.layer])).toEqual([['plate', 'below-keys'], ['round', 'above-keys']])
    expect(hit(layout, .2, .2)).toEqual({ type: 'key', keyId: 'key-1' })
    expect(hit(layout, 1.25, 1.25)).toEqual({ type: 'key', keyId: 'trackball-1' })
    expect(hit(layout, 2.45, 2.45)).toEqual({ type: 'key', keyId: 'trackball-1' })
    // In the corner of its frame, outside the circle and without a base there, is nothing.
    layout.parts = [{ ...part('trackball'), shape: { primary: { width: mmToU(34), height: mmToU(34) }, stepped: false } }]
    expect(hit({ ...layout, keys: [] }, 1.75, 1.75).type).toBe('key')
  })
  it('have a board under the keys, and one they hide is still taken by a marquee', () => {
    const layout = layoutOf([part('board')], [key('key-1', 0, 0), key('key-2', 0, 1)])
    expect(hit(layout, .5, .5)).toEqual({ type: 'key', keyId: 'key-1' })
    expect(hit({ ...layout, keys: [] }, .5, .5)).toEqual({ type: 'key', keyId: 'board-1' })
    const items = layoutItems(layout)
    expect(items.map(item => item.id)).toEqual(['board-1', 'key-1', 'key-2'])
    expect(selectMarquee(items, selectKeys(items, []), { minX: -1, minY: -1, maxX: 2, maxY: 3 }, false).selectedKeyIds).toContain('board-1')
  })
})

describe('the inspector operations', () => {
  const ball = (layout: KeyboardLayout) => layout.parts[0] as Trackball, board = (layout: KeyboardLayout) => layout.parts[0] as Board
  it('set the base that goes with the ball, and fit it so that it is not drawn', () => {
    let layout = apply(layoutOf([part('trackball')]), setDiameter(['trackball-1'], mmToU(19)))
    expect(ball(layout).shape.primary).toEqual({ width: 2.5, height: 2.5 })
    layout = apply(layout, setGuideBase(['trackball-1']))
    expect(ball(layout).shape.primary).toEqual({ width: 1.75, height: 1.75 })
    layout = apply(apply(layout, setDiameter(['trackball-1'], mmToU(30))), setGuideBase(['trackball-1']))
    expect(ball(layout).shape.primary).toEqual({ width: 2.25, height: 2.25 })
    layout = apply(apply(layout, setBallOffset(['trackball-1'], 'y', .5)), fitBaseToBall(['trackball-1']))
    expect([trackballHasBase(ball(layout)), ball(layout).circle.offset, ball(layout).position]).toEqual([false, { x: 0, y: 0 }, { x: 0, y: 0 }])
    expect(computePartVisuals(ball(layout), 'drawn', '#FFFFFF').map(visual => visual.shape)).toEqual(['round'])
  })
  it('set the color of a base, which goes with the base', () => {
    const id = ['trackball-1']
    let layout = apply(layoutOf([part('trackball')]), setBaseColor(id, '#202024'))
    expect([ball(layout).baseColor, ball(layout).color]).toEqual(['#202024', '#E9E9EC'])
    layout = apply(layout, setDiameter(id, mmToU(19)))
    expect(ball(layout).baseColor).toBe('#202024')
    layout = apply(layout, fitBaseToBall(id))
    expect(ball(layout).baseColor).toBe('#A7ABB2')
    expect(setBaseColor(id, '#202024').update(layout).parts).toEqual(layout.parts)
  })
  it('set the size and the name of a board by its type, and the name alone', () => {
    let layout = apply(layoutOf([part('board')]), setBoardLabel(['board-1'], ' My board '))
    expect(board(layout).label).toBe('My board')
    layout = apply(layout, setBoardType(['board-1'], BOARD_TYPES[3]))
    expect([board(layout).label, board(layout).shape.primary]).toEqual(['Pico', { width: mmToU(21), height: mmToU(51) }])
    layout = apply(layout, setFootprint(['board-1'], 'width', 1))
    expect(board(layout).label).toBe('Pico')
    expect(board(apply(layout, setBoardLabel(['board-1'], '')))).not.toHaveProperty('label')
  })
})

describe.each(['trackball', 'board'] as const)('a %s', kind => {
  const id = `${kind}-1`
  it('is placed with its defaults, turned, copied, pasted and deleted, each in one step back', () => {
    const empty = layoutOf([]), { operation, addedKeyIds } = prepareAddPart(empty, createLifecycleSession(empty).ids, kind, { x: 4, y: 2 })
    const layout = apply(empty, operation)
    expect([addedKeyIds, layout.parts]).toEqual([[id], [part(kind, 4, 2)]])
    const turned = applyGeometryCommit(layout, createHistory(), createNumericRotationCommit(layout, [id], 'rotate-selection', 'center', 90))
    expect(turned.layout.parts[0].rotation).toBe(90)
    expect(undoDocument(turned.history, turned.layout).layout.parts).toEqual(layout.parts)
    expect(apply(layout, setPartRotation([id], 270)).parts[0]).toEqual({ ...layout.parts[0], rotation: 270 })
    const session = createLifecycleSession(layout)
    setClipboardPayload(session, copyKeysPayload(layout, [id]))
    const paste = preparePaste(layout, session)!, pasted = apply(layout, paste.operation)
    acceptPaste(session, paste)
    expect(pasted.parts.map(item => item.id)).toEqual([id, `${kind}-2`])
    expect({ ...pasted.parts[1], id: '', position: 0 }).toEqual({ ...layout.parts[0], id: '', position: 0 })
    expect(apply(pasted, deleteKeys([id])).parts.map(item => item.id)).toEqual([`${kind}-2`])
    expect(layout.keys).toEqual(empty.keys)
  })
  it('is refused with a size that is not above 0, and with the ID of a key or another part', () => {
    const severities = (layout: KeyboardLayout) => validateKeyboardLayout(layout).map(issue => issue.severity)
    const good = part(kind)
    expect(severities(layoutOf([good]))).not.toContain('error')
    for (const width of [0, -1]) expect(severities(layoutOf([{ ...good, shape: { primary: { width, height: 1 }, stepped: false } }]))).toContain('error')
    if (good.kind === 'trackball') for (const diameter of [0, -1]) expect(severities(layoutOf([{ ...good, circle: { ...good.circle, diameter } }]))).toContain('error')
    expect(severities(layoutOf([{ ...good, id: 'key-1' }]))).toContain('error')
    expect(severities(layoutOf([good, createDefaultEncoder({ id, position: { x: 9, y: 0 } })]))).toContain('error')
  })
})

it('recovery brings both back, and a checkpoint with knobs alone too', () => {
  const values = new Map<string, string>()
  const storage = { getItem: (name: string) => values.get(name) ?? null, setItem: (name: string, value: string) => { values.set(name, value) }, removeItem: (name: string) => { values.delete(name) } } as unknown as Storage
  for (const parts of [[part('trackball'), part('board', 4)], [part('encoder')]]) {
    const layout = layoutOf(parts)
    writeEditorSessionRecovery(layout, storage)
    expect(readEditorSessionRecovery(storage)).toEqual(layout)
  }
})

it('recovery reads a trackball written before bases had a color with the default one', () => {
  const layout = layoutOf([part('trackball')]), [name] = ['indivijewel-box:editor-session-recovery']
  const old = structuredClone(layout) as unknown as { parts: { baseColor?: string }[] }
  delete old.parts[0].baseColor
  const storage = { getItem: (key: string) => key === name ? JSON.stringify({ version: 1, layout: old }) : null } as unknown as Storage
  expect(readEditorSessionRecovery(storage)).toEqual(layout)
})
