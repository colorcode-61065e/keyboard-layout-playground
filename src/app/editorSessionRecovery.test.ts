import { describe, expect, it, vi } from 'vitest'
import { createDefaultEncoder } from '../core/model/defaults'
import { createInitialLayout } from '../features/layout-editor/editor/initialLayout'
import { readEditorSessionRecovery, writeEditorSessionRecovery } from './editorSessionRecovery'

function memoryStorage(): Storage {
  const values = new Map<string, string>()
  return {
    get length() { return values.size },
    clear: () => values.clear(),
    getItem: key => values.get(key) ?? null,
    key: index => [...values.keys()][index] ?? null,
    removeItem: key => { values.delete(key) },
    setItem: (key, value) => { values.set(key, value) },
  }
}

describe('same-tab Editor Document recovery', () => {
  it('recovers the last committed Formal Document, including source hints, without transient Editor state', () => {
    const storage = memoryStorage()
    const layout = createInitialLayout()
    layout.metadata.name = 'Before background'
    layout.tomlRunHints = [{ keyIds: ['key-0-0'], direction: 'row', sourceOrder: 0 }]
    layout.kleSemantic = { background: '#FFFFFF' }
    writeEditorSessionRecovery(layout, storage)
    layout.metadata.name = 'Uncommitted preview'
    const recovered = readEditorSessionRecovery(storage)
    expect(recovered?.metadata.name).toBe('Before background')
    expect(recovered?.tomlRunHints).toEqual([{ keyIds: ['key-0-0'], direction: 'row', sourceOrder: 0 }])
    expect(recovered?.kleSemantic).toEqual({ background: '#FFFFFF' })
    expect(recovered).not.toHaveProperty('selection')
    expect(recovered).not.toHaveProperty('history')
    expect(recovered).not.toHaveProperty('gesture')
  })

  it('reads a checkpoint written before there were parts, and one with parts', () => {
    const storage = memoryStorage(), layout = createInitialLayout()
    const { parts, ...older } = layout
    expect(parts).toEqual([])
    storage.setItem('indivijewel-box:editor-session-recovery', JSON.stringify({ version: 1, layout: older }))
    expect(readEditorSessionRecovery(storage)).toEqual(layout)
    layout.parts = [createDefaultEncoder({ id: 'encoder-1', position: { x: 9, y: 0 } })]
    writeEditorSessionRecovery(layout, storage)
    expect(readEditorSessionRecovery(storage)).toEqual(layout)
    storage.setItem('indivijewel-box:editor-session-recovery', JSON.stringify({ version: 1, layout: { ...older, parts: [{ id: 'encoder-1' }] } }))
    expect(readEditorSessionRecovery(storage)).toBeUndefined()
  })

  it('replaces the checkpoint for a new/imported session', () => {
    const storage = memoryStorage()
    const previous = createInitialLayout()
    writeEditorSessionRecovery(previous, storage)
    const replacement = createInitialLayout()
    replacement.keys = []
    replacement.metadata.name = 'New session'
    writeEditorSessionRecovery(replacement, storage)
    expect(readEditorSessionRecovery(storage)).toEqual(replacement)
  })

  it('falls back for corrupt, incompatible, or structurally invalid payloads', () => {
    const storage = memoryStorage()
    storage.setItem('indivijewel-box:editor-session-recovery', '{broken')
    expect(readEditorSessionRecovery(storage)).toBeUndefined()
    storage.setItem('indivijewel-box:editor-session-recovery', JSON.stringify({ version: 2, layout: createInitialLayout() }))
    expect(readEditorSessionRecovery(storage)).toBeUndefined()
    storage.setItem('indivijewel-box:editor-session-recovery', JSON.stringify({ version: 1, layout: { version: 1 } }))
    expect(readEditorSessionRecovery(storage)).toBeUndefined()
  })

  it('moves a checkpoint saved under the former key to the current key', () => {
    const storage = memoryStorage()
    const layout = createInitialLayout()
    layout.metadata.name = 'Saved before the rename'
    storage.setItem('indivijewel-studio:editor-session-recovery', JSON.stringify({ version: 1, layout }))
    expect(readEditorSessionRecovery(storage)?.metadata.name).toBe('Saved before the rename')
    expect(storage.getItem('indivijewel-studio:editor-session-recovery')).toBeNull()
    expect(JSON.parse(storage.getItem('indivijewel-box:editor-session-recovery') ?? 'null')?.layout.metadata.name)
      .toBe('Saved before the rename')
    expect(readEditorSessionRecovery(storage)?.metadata.name).toBe('Saved before the rename')
  })

  it('ignores the former key when the current key already holds a checkpoint', () => {
    const storage = memoryStorage()
    const current = createInitialLayout()
    current.metadata.name = 'Current'
    const former = createInitialLayout()
    former.metadata.name = 'Former'
    writeEditorSessionRecovery(current, storage)
    storage.setItem('indivijewel-studio:editor-session-recovery', JSON.stringify({ version: 1, layout: former }))
    expect(readEditorSessionRecovery(storage)?.metadata.name).toBe('Current')
    expect(storage.getItem('indivijewel-studio:editor-session-recovery')).not.toBeNull()
  })

  it('still recovers the former checkpoint when the current key cannot be written', () => {
    const storage = memoryStorage()
    const layout = createInitialLayout()
    layout.metadata.name = 'Former'
    storage.setItem('indivijewel-studio:editor-session-recovery', JSON.stringify({ version: 1, layout }))
    vi.spyOn(storage, 'setItem').mockImplementation(() => { throw new Error('quota') })
    expect(readEditorSessionRecovery(storage)?.metadata.name).toBe('Former')
    expect(storage.getItem('indivijewel-studio:editor-session-recovery')).not.toBeNull()
  })

  it('continues editing when browser storage read or write throws', () => {
    const storage = memoryStorage()
    vi.spyOn(storage, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(storage, 'setItem').mockImplementation(() => { throw new Error('quota') })
    expect(readEditorSessionRecovery(storage)).toBeUndefined()
    expect(() => writeEditorSessionRecovery(createInitialLayout(), storage)).not.toThrow()
  })
})
