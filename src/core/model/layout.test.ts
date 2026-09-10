import { expect, it } from 'vitest'
import { keyWorldBounds } from '../geometry/selection'
import { beginGesture, commitGesture } from '../editor/gesture'
import { applyGeometryPatch, createHistory, pushHistory, redo, snapshotGeometry, undo } from '../editor/history'
import { createDefaultKey, createDefaultLayout } from './defaults'
import type { Key } from './layout'

it('accepts Full Key directly in Geometry and runtime APIs, preserving current non-Geometry data through Undo/Redo', () => {
  const layout = createDefaultLayout({ name: 'Integration' })
  const key: Key = {
    ...createDefaultKey({ id: 'a', position: { x: -2, y: -3 }, primary: { width: 2, height: 1 } }),
    legend: { text: { center: '日本語\n◆' }, colors: {}, sizes: {}, kleHtml: { center: '<b>A</b>' } },
    groupId: 'g', tagIds: ['t'], kleSemantic: { nub: true },
    kleRoundTrip: { originalPosition: { x: -2, y: -3 }, originalRotation: { x: 0, y: 0, angle: 0 } },
  }
  layout.keys = [key, createDefaultKey({ id: 'other', position: { x: 10, y: 0 }, primary: { width: 1, height: 1 } })]
  expect(keyWorldBounds(key)).toEqual({ minX: -2, minY: -3, maxX: 0, maxY: -2 })
  const snapshots = snapshotGeometry(layout.keys)
  expect(Object.keys(snapshots[0]).sort()).toEqual(['id', 'position', 'rotation', 'shape'])
  const runtime = beginGesture(layout.keys, ['a'], 1, { x: 0, y: 0 }, { kind: 'move', anchorKeyId: 'a', gridSpacing: { x: 0.125, y: 0.125 }, snapMode: 'free' })
  expect(runtime.session.startSnapshots[0]).toEqual(snapshots[0])
  const result = commitGesture(runtime, { x: 1, y: 2 })
  if (result.status !== 'committed') throw new Error('Expected commit')
  expect(result.historyEntry.after[0]).not.toHaveProperty('legend')
  const applied: Key[] = applyGeometryPatch(layout.keys, result.patch)
  const history = pushHistory(createHistory(), result)
  expect(applied[0].position).toEqual({ x: -1, y: -1 })
  expect(layout.keys[0].position).toEqual({ x: -2, y: -3 })
  // Geometry-only history must preserve newer non-geometry edits, not replay old style/text.
  const current: Key[] = [{ ...applied[0], legend: { ...applied[0].legend, text: { center: 'new' } }, keycapStyle: { profile: 'JEWEL', baseColor: '#303034', stoneColor: '#8A63A8' }, groupId: 'new-group', tagIds: ['new-tag'] }, applied[1]]
  const restored = undo(history, current)
  const typedBefore: readonly Key[] = restored.geometry
  const replayed = redo(restored.history, typedBefore)
  const typedAfter: readonly Key[] = replayed.geometry
  for (const geometry of [typedBefore, typedAfter]) {
    expect(geometry.map(k => k.id)).toEqual(['a', 'other'])
    expect(geometry[1]).toBe(layout.keys[1])
    expect(geometry[0].legend).toBe(current[0].legend)
    expect(geometry[0].keycapStyle).toBe(current[0].keycapStyle)
    expect(geometry[0].groupId).toBe('new-group')
    expect(geometry[0].tagIds).toEqual(['new-tag'])
    expect(geometry[0].switchMount).toBe('mx')
    expect(geometry[0].kleSemantic).toBe(key.kleSemantic)
    expect(geometry[0].kleRoundTrip).toBe(key.kleRoundTrip)
  }
  expect(typedBefore[0].position).toEqual(key.position)
  expect(typedAfter[0].position).toEqual(applied[0].position)
})
