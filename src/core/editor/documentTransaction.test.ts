import { describe, expect, it } from 'vitest'
import { createDefaultGroup, createDefaultKey, createDefaultLayout } from '../model/defaults'
import { createHistory } from './history'
import { commitDocument } from './documentTransaction'
import { redoGeometry, undoGeometry } from '../../features/layout-editor/move/document'

function fixture() {
  const layout = createDefaultLayout({ name: 'Document transaction' })
  layout.keys = [0, 1, 2].map(index => ({
    ...createDefaultKey({ id: `key-${index}`, position: { x: index, y: 0 }, primary: { width: 1, height: 1 } }),
    kleRoundTrip: { originalPosition: { x: index, y: 0 }, originalRotation: { x: 0, y: 0, angle: 0 } },
  }))
  layout.kleRoundTrip = { originalRows: [['A', 'B', 'C']] }
  layout.tomlRunHints = [{ keyIds: layout.keys.map(key => key.id), direction: 'row', sourceOrder: 0 }]
  return layout
}

describe('Document-level transaction', () => {
  it('commits a complete Layout candidate through validation and the shared History stack', () => {
    const layout = fixture()
    const result = commitDocument(layout, createHistory(), { affectedKeyIds: ['key-1'], update: candidate => ({
      ...candidate,
      groups: [...candidate.groups, createDefaultGroup('group-1', 'One')],
      keys: candidate.keys.map(key => key.id === 'key-1' ? { ...key, groupId: 'group-1' } : key),
    }) })
    expect(result.status).toBe('committed')
    expect(result.layout.groups).toEqual([{ id: 'group-1', name: 'One', color: '#C9B5DD' }])
    expect(result.layout.keys[1].groupId).toBe('group-1')
    expect(result.issues.filter(issue => issue.severity === 'error')).toEqual([])
    expect(result.history.past).toHaveLength(1)
    expect(result.history.past[0].kind).toBe('document')
  })

  it('owns the candidate and immutable snapshots, preserving all KLE source metadata', () => {
    const layout = fixture()
    const before = structuredClone(layout)
    const result = commitDocument(layout, createHistory(), { affectedKeyIds: [], update: candidate => {
      candidate.groups.push(createDefaultGroup('group-1', 'Mutable candidate'))
      candidate.metadata.name = 'Changed'
      return candidate
    } })
    expect(layout).toEqual(before)
    expect(result.layout.kleRoundTrip).toEqual(before.kleRoundTrip)
    expect(result.layout.keys.map(key => key.kleRoundTrip)).toEqual(before.keys.map(key => key.kleRoundTrip))
    const entry = result.history.past[0]
    expect(entry.kind).toBe('document')
    if (entry.kind !== 'document') throw new Error('Expected document entry')
    expect(Object.isFrozen(entry.beforeLayout)).toBe(true)
    expect(Object.isFrozen(entry.afterLayout)).toBe(true)
  })

  it('does not create History for a formal no-op or clear its redo branch', () => {
    const layout = fixture()
    const changed = commitDocument(layout, createHistory(), { affectedKeyIds: [],
      update: candidate => ({ ...candidate, groups: [createDefaultGroup('group-1', 'One')] }) })
    const undone = undoGeometry(changed.layout, changed.history)
    const noop = commitDocument(undone.layout, undone.history, { affectedKeyIds: [], update: candidate => candidate })
    expect(noop.status).toBe('noop')
    expect(noop.layout).toBe(undone.layout)
    expect(noop.history).toBe(undone.history)
    expect(noop.history.future).toHaveLength(1)
  })

  it('does not rewrite Run Hints while resolving a formal no-op', () => {
    const layout = fixture()
    layout.tomlRunHints = [{ keyIds: ['key-0', 'key-0', 'key-2'], direction: 'row', sourceOrder: 0 }]
    const result = commitDocument(layout, createHistory(), { affectedKeyIds: 'all', update: candidate => candidate })
    expect(result.status).toBe('noop')
    expect(result.layout).toBe(layout)
    expect(result.layout.tomlRunHints).toEqual(layout.tomlRunHints)
  })

  it('rejects Semantic Errors without changing document or History', () => {
    const layout = fixture()
    const history = createHistory()
    const result = commitDocument(layout, history, { affectedKeyIds: [], update: candidate => ({ ...candidate,
      groups: [createDefaultGroup('group-1', 'A'), createDefaultGroup('group-1', 'B')] }) })
    expect(result.status).toBe('rejected')
    expect(result.layout).toBe(layout)
    expect(result.history).toBe(history)
    expect(result.issues).toContainEqual(expect.objectContaining({ code: 'id.duplicate_group', severity: 'error' }))
  })

  it('revalidates affected Run Hints and atomically undoes/redoes full document state', () => {
    const layout = fixture()
    const result = commitDocument(layout, createHistory(), { affectedKeyIds: ['key-1'], update: candidate => ({ ...candidate,
      keys: candidate.keys.map(key => key.id === 'key-1' ? { ...key, position: { ...key.position, y: .5 } } : key) }) })
    expect(result.layout.tomlRunHints).toBeUndefined()
    const undone = undoGeometry(result.layout, result.history)
    expect(undone.layout).toEqual(layout)
    const redone = redoGeometry(undone.layout, undone.history)
    expect(redone.layout).toEqual(result.layout)
  })
})
