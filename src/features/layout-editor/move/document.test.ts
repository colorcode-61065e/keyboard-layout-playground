import { describe, expect, it } from 'vitest'
import { beginGesture, cancelGesture, commitGesture } from '../../../core/editor/gesture'
import { createHistory } from '../../../core/editor/history'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { KeyboardLayout } from '../../../core/model/layout'
import { applyMoveCommit, redoMove, undoMove } from './document'

function layout(count = 3): KeyboardLayout {
  const value = createDefaultLayout({ name: 'Move document' })
  value.editor.snapMode = 'free'
  value.keys = Array.from({ length: count }, (_, index) => createDefaultKey({
    id: String(index), position: { x: index, y: 0 }, primary: { width: 1, height: 1 },
  }))
  return value
}

function commit(value: KeyboardLayout, targets: string[], anchorKeyId: string, end: { x: number; y: number }) {
  return commitGesture(beginGesture(value.keys, targets, 5, { x: 0, y: 0 }, {
    kind: 'move', anchorKeyId, snapMode: value.editor.snapMode, gridSpacing: value.editor.gridSpacing,
  }), end)
}

describe('Move document transaction', () => {
  it.each([['single', ['0']], ['multi', ['0', '1']], ['group', ['1', '2']]] as const)(
    '%s Move creates one entry and Undo/Redo restores the target set atomically', (_name, targets) => {
      const before = layout()
      const result = applyMoveCommit(before, createHistory(), commit(before, [...targets], targets[0], { x: 1.25, y: -.5 }))
      expect(result.history.past).toHaveLength(1)
      expect(result.layout.keys.filter(key => targets.includes(key.id as never)).map(key => key.position))
        .toEqual(targets.map(id => ({ x: Number(id) + 1.25, y: -.5 })))
      const undone = undoMove(result.layout, result.history)
      expect(undone.layout.keys.map(key => key.position)).toEqual(before.keys.map(key => key.position))
      expect(undone.history.future).toHaveLength(1)
      const redone = redoMove(undone.layout, undone.history)
      expect(redone.layout.keys.map(key => key.position)).toEqual(result.layout.keys.map(key => key.position))
      expect(redone.history.past).toHaveLength(1)
    })

  it('does not push click/no-op or cancel and preserves redo', () => {
    const before = layout()
    const active = beginGesture(before.keys, ['0'], 5, { x: 0, y: 0 }, {
      kind: 'move', anchorKeyId: '0', snapMode: 'free', gridSpacing: before.editor.gridSpacing,
    })
    for (const result of [commitGesture(active, { x: 0, y: 0 }), cancelGesture(active)]) {
      const applied = applyMoveCommit(before, createHistory(), result)
      expect(applied.layout).toBe(before)
      expect(applied.history.past).toHaveLength(0)
    }
  })

  it('preserves KLE round-trip fields and changes only position geometry', () => {
    const before = layout()
    before.kleRoundTrip = { originalRows: [['A', 'B', 'C']] }
    before.keys[1].kleRoundTrip = { originalPosition: { x: 1, y: 0 }, originalRotation: { x: 0, y: 0, angle: 15 } }
    before.keys[1] = { ...before.keys[1], rotation: 15 }
    const result = applyMoveCommit(before, createHistory(), commit(before, ['1'], '1', { x: -2, y: 3 }))
    expect(result.layout.kleRoundTrip).toBe(before.kleRoundTrip)
    expect(result.layout.keys[1].kleRoundTrip).toBe(before.keys[1].kleRoundTrip)
    expect(result.layout.keys[1].rotation).toBe(15)
    expect(result.layout.keys[1].shape).toEqual(before.keys[1].shape)
    expect(result.issues.filter(issue => issue.severity === 'error')).toEqual([])
  })

  it('retains valid TOML runs, splits valid 3+ subsequences, and drops invalid remnants', () => {
    const all = layout(7)
    all.tomlRunHints = [{ keyIds: all.keys.map(key => key.id), direction: 'row', sourceOrder: 4, pitchUnit: 'u' }]
    const translated = applyMoveCommit(all, createHistory(), commit(all, all.keys.map(key => key.id), '3', { x: 2, y: 1 }))
    expect(translated.layout.tomlRunHints).toEqual(all.tomlRunHints)
    const partial = applyMoveCommit(all, createHistory(), commit(all, ['3'], '3', { x: 0, y: 1 }))
    expect(partial.layout.tomlRunHints).toEqual([
      { keyIds: ['0', '1', '2'], direction: 'row', sourceOrder: 4, pitchUnit: 'u' },
      { keyIds: ['4', '5', '6'], direction: 'row', sourceOrder: 4, pitchUnit: 'u' },
    ])
    const short = layout(3)
    short.tomlRunHints = [{ keyIds: ['0', '1', '2'], direction: 'row', sourceOrder: 0 }]
    expect(applyMoveCommit(short, createHistory(), commit(short, ['1'], '1', { x: 0, y: 1 })).layout.tomlRunHints).toBeUndefined()
  })
})
