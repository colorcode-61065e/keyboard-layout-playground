import { describe, expect, it, vi } from 'vitest'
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
    storage.setItem('indivijewel-studio:editor-session-recovery', '{broken')
    expect(readEditorSessionRecovery(storage)).toBeUndefined()
    storage.setItem('indivijewel-studio:editor-session-recovery', JSON.stringify({ version: 2, layout: createInitialLayout() }))
    expect(readEditorSessionRecovery(storage)).toBeUndefined()
    storage.setItem('indivijewel-studio:editor-session-recovery', JSON.stringify({ version: 1, layout: { version: 1 } }))
    expect(readEditorSessionRecovery(storage)).toBeUndefined()
  })

  it('continues editing when browser storage read or write throws', () => {
    const storage = memoryStorage()
    vi.spyOn(storage, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(storage, 'setItem').mockImplementation(() => { throw new Error('quota') })
    expect(readEditorSessionRecovery(storage)).toBeUndefined()
    expect(() => writeEditorSessionRecovery(createInitialLayout(), storage)).not.toThrow()
  })
})
