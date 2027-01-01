import { describe, expect, it } from 'vitest'
import { commitDocument } from '../../../core/editor/documentTransaction'
import { createHistory, undoDocument } from '../../../core/editor/history'
import { exportToml } from '../../../core/io/toml/export'
import { importToml } from '../../../core/io/toml/import'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { KeyboardLayout } from '../../../core/model/layout'
import { mmToU } from '../../../core/units/measurement'
import { KEY_PITCHES } from '../palette/keyPitch'
import { createKeySet, KEY_SET_IDS } from '../palette/keySets'
import { createPlacementSnapshot, placementCandidate } from '../placement/placement'
import { prepareAddKeySet } from './lifecycleCommands'
import { createLifecycleSession } from './lifecycleSession'

const settings = { pitch: '1u', columns: 5, rows: 5, legends: true } as const
const place = (layout: KeyboardLayout, set = createKeySet('blank', settings), at = { x: .37, y: -2.11 }) => {
  const prepared = prepareAddKeySet(layout, createLifecycleSession(layout).ids, set, at)
  return { prepared, next: prepared.operation.update(layout) }
}
const exported = (layout: KeyboardLayout) => {
  const result = exportToml(layout)
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  const imported = importToml(result.text)
  if (!imported.ok) throw new Error('Import failed')
  return { text: result.text, layout: imported.layout }
}

describe('adding a set', () => {
  it('appends every key with new IDs, no Group, and its runs after the existing ones', () => {
    const layout = place(createDefaultLayout({ name: 'Set' })).next
    layout.tomlRunHints = layout.tomlRunHints!.map(hint => ({ ...hint, sourceOrder: hint.sourceOrder + 7 }))
    const before = structuredClone(layout)
    const { prepared, next } = place(layout)
    expect(layout).toEqual(before)
    expect(prepared.addedKeyIds).toEqual(Array.from({ length: 25 }, (_, index) => `key-${index + 26}`))
    expect(next.keys.slice(25).map(key => key.id)).toEqual(prepared.addedKeyIds)
    expect(next.groups).toEqual([])
    expect(next.keys.every(key => key.groupId === undefined)).toBe(true)
    expect(next.tomlRunHints!.slice(0, 5)).toEqual(before.tomlRunHints)
    expect(next.tomlRunHints!.slice(5).map(hint => hint.sourceOrder)).toEqual([12, 13, 14, 15, 16])
  })

  it('is one accepted transaction even at the largest size', () => {
    const layout = createDefaultLayout({ name: 'Large' })
    const { prepared } = place(layout, createKeySet('blank', { ...settings, columns: 20, rows: 20 }))
    const result = commitDocument(layout, createHistory(), prepared.operation)
    expect(result.status).toBe('committed')
    expect(result.layout.keys.map(key => key.id)).toEqual(prepared.addedKeyIds)
    expect(result.layout.keys).toHaveLength(400)
    expect(result.layout.tomlRunHints).toHaveLength(20)
    const undone = undoDocument(result.history, result.layout)
    expect(undone.layout).toEqual(layout)
    expect(undone.history.past).toHaveLength(0)
  })

  const placements = [['free', .1], ['grid', mmToU(4.25)], ['grid', .25], ['grid', mmToU(4)]] as const
  describe.each(KEY_SET_IDS)('%s', id => {
    it.each(KEY_PITCHES.flatMap(pitch => placements.map(([snapMode, step]) => [pitch, snapMode, step] as const)))(
      'at %s, placed in %s mode (%f), is written as runs and read back at the same places', (pitch, snapMode, step) => {
        const set = createKeySet(id, { ...settings, pitch })
        for (let index = 0; index < 8; index++) {
          const layout = createDefaultLayout({ name: 'Round trip' })
          const at = placementCandidate(createPlacementSnapshot(set, { ...layout.editor, snapMode, gridSpacing: { x: step, y: step } }),
            { x: index * 1.2347 - 4.1, y: 3.3 - index * .7713 })!.position
          const { next } = place(layout, set, at)
          const { text, layout: back } = exported(next)
          expect(text.match(/\[\[run\]\]/g) ?? []).toHaveLength(set.runs.length)
          expect(back.keys.map(key => key.id)).toEqual(next.keys.map(key => key.id))
          back.keys.forEach((key, i) => {
            expect(Math.abs(key.position.x - next.keys[i].position.x)).toBeLessThan(1e-6)
            expect(Math.abs(key.position.y - next.keys[i].position.y)).toBeLessThan(1e-6)
          })
        }
      })
  })

  it('writes the runs also when a standalone key comes before them', () => {
    const layout = createDefaultLayout({ name: 'Before' })
    layout.keys = [createDefaultKey({ id: 'key-1', position: { x: -9, y: 0 }, primary: { width: 1, height: 1 } })]
    expect(exported(place(layout).next).text.match(/\[\[(run|key)\]\]/g)).toEqual([...Array(5).fill('[[run]]'), '[[key]]'])
  })
})

describe('snapping the rectangle around a set', () => {
  const step = mmToU(4.25)
  const editor = { ...createDefaultLayout({ name: '' }).editor, gridSpacing: { x: step, y: step } }

  it('can put the right side of a 1u 2 × 5 set on the grid', () => {
    const set = createKeySet('blank', { ...settings, columns: 2, rows: 5 })
    const candidate = placementCandidate(createPlacementSnapshot(set, editor), { x: -.995, y: 2.5 })!
    expect(candidate.position.x + set.width).toBeCloseTo(0, 12)
    expect(candidate.snappedCorner!.x).toBeCloseTo(0, 12)
  })
  it.each(KEY_SET_IDS)('%s at 17mm always stops by its top left', id => {
    for (const columns of [1, 5, 20]) {
      const set = createKeySet(id, { ...settings, pitch: '17mm', columns, rows: columns })
      for (let index = 0; index < 401; index++) {
        const candidate = placementCandidate(createPlacementSnapshot(set, editor), { x: index * .0137 - 2, y: 1 - index * .0091 })!
        expect(candidate.snappedCorner).toEqual(candidate.position)
      }
    }
  })
  it('snaps in relative grid as well, and rounds nothing in free mode', () => {
    const set = createKeySet('blank', settings)
    const at = { x: 1.2345678, y: -.7654321 }
    expect(placementCandidate(createPlacementSnapshot(set, { ...editor, snapMode: 'relative-grid' }), at))
      .toEqual(placementCandidate(createPlacementSnapshot(set, editor), at))
    expect(placementCandidate(createPlacementSnapshot(set, { ...editor, snapMode: 'free' }), at))
      .toEqual({ position: { x: at.x - 2.5, y: at.y - 2.5 } })
  })
})
