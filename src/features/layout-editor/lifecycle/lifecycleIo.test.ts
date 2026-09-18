import { describe, expect, it } from 'vitest'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import { commitDocument } from '../../../core/editor/documentTransaction'
import { createHistory, undoDocument } from '../../../core/editor/history'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { KeyboardLayout, TomlRunDirection } from '../../../core/model/layout'
import { exportKle } from '../../../core/io/kle/export'
import { importKle } from '../../../core/io/kle/import'
import { exportToml } from '../../../core/io/toml/export'
import { importToml } from '../../../core/io/toml/import'
import { copyKeysPayload, deleteKeys, prepareAddKey, prepareDuplicatePayload } from './lifecycleCommands'
import { acceptPaste, createLifecycleSession, preparePaste, setClipboardPayload } from './lifecycleSession'

function importedKle(): KeyboardLayout {
  const result = importKle(JSON.stringify([{ name: 'Source', unknownMetadata: 'keep' }, [{ r: 17, rx: 2, ry: 3, unsupportedProperty: 'keep too' }, 'A', 'B', 'C']]))
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  return result.layout
}
function runLayout(direction: TomlRunDirection = 'row'): KeyboardLayout {
  const layout = createDefaultLayout({ name: 'Run source' })
  const sign = direction.startsWith('-') ? -1 : 1
  const horizontal = direction.endsWith('row')
  layout.keys = Array.from({ length: 4 }, (_, i) => createDefaultKey({ id: `key-${i + 1}`,
    position: { x: horizontal ? sign * i * 17 / 19.05 : .125, y: horizontal ? -.35 : sign * i * 17 / 19.05 },
    primary: { width: .84, height: .84 } }))
  layout.tomlRunHints = [{ keyIds: layout.keys.map(key => key.id), direction, sourceOrder: 7, pitchUnit: 'mm' }]
  return layout
}
function duplicate(layout: KeyboardLayout, selected = layout.keys.map(key => key.id)) {
  const session = createLifecycleSession(layout)
  const prepared = prepareDuplicatePayload(layout, session.ids, copyKeysPayload(layout, selected)!)!
  return commitDocument(layout, createHistory(), prepared.operation)
}
function assertTomlStable(layout: KeyboardLayout) {
  const exported = exportToml(layout)
  expect(exported.ok, JSON.stringify(exported.issues)).toBe(true)
  if (!exported.ok) throw new Error(JSON.stringify(exported.issues))
  const imported = importToml(exported.text)
  expect(imported.ok).toBe(true)
  if (!imported.ok) throw new Error(JSON.stringify(imported.issues))
  expect(imported.layout.keys.map(key => key.id)).toEqual(layout.keys.map(key => key.id))
  expect(imported.layout.keys.map(key => key.legend)).toEqual(layout.keys.map(key => key.legend))
  const again = exportToml(imported.layout)
  expect(again.ok && again.text).toBe(exported.text)
  return exported.text
}

describe('Lifecycle KLE source preservation and Export boundaries', () => {
  it('preserves existing KLE source metadata while duplicate keys omit round-trip source', () => {
    const layout = importedKle()
    const before = structuredClone(layout)
    const copied = duplicate(layout)
    expect(copied.status).toBe('committed')
    expect(copied.layout.kleRoundTrip).toEqual(before.kleRoundTrip)
    expect(copied.layout.keys.slice(0, 3)).toEqual(before.keys)
    expect(copied.layout.keys.slice(3).every(key => !Object.hasOwn(key, 'kleRoundTrip'))).toBe(true)
    expect(layout).toEqual(before)
    const output = exportKle(copied.layout)
    expect(output.ok).toBe(true)
    expect(output.issues).toContainEqual(expect.objectContaining({ code: 'kle.export.unknown_source_loss', severity: 'warning' }))
    const undone = undoDocument(copied.history, copied.layout)
    expect(exportKle(undone.layout)).toEqual(exportKle(layout))
  })

  it.each(['add', 'delete'] as const)('restores whole-source reuse after %s then Undo', action => {
    const layout = importedKle()
    const baseline = exportKle(layout)
    expect(baseline.ok).toBe(true)
    const session = createLifecycleSession(layout)
    const operation = action === 'add'
      ? prepareAddKey(layout, session.ids, { position: { x: -3.333, y: 7 }, primary: { width: 1, height: 1 } }).operation
      : deleteKeys([layout.keys[1].id])
    const changed = commitDocument(layout, createHistory(), operation)
    expect(changed.layout.kleRoundTrip).toEqual(layout.kleRoundTrip)
    const exported = exportKle(changed.layout)
    expect(exported.ok).toBe(true)
    expect(exported.issues).toContainEqual(expect.objectContaining({ code: 'kle.export.unknown_source_loss' }))
    const undone = undoDocument(changed.history, changed.layout)
    const restored = exportKle(undone.layout)
    expect(restored).toEqual(baseline)
    expect(restored.ok && restored.text).toBe(JSON.stringify(layout.kleRoundTrip?.originalRows, null, 2) + '\n')
    expect(restored.issues.some(issue => issue.code === 'kle.export.unknown_source_loss')).toBe(false)
  })

  it('does not reject or convert multiline Legend during editing; KLE keeps its Export error', () => {
    const layout = runLayout()
    layout.keys[0].legend.text.center = '  first\nsecond  '
    layout.keys[0].legend.kleHtml = { center: '<img onerror="throw 1">' }
    const result = duplicate(layout, ['key-1'])
    expect(result.status).toBe('committed')
    expect(result.layout.keys.at(-1)?.legend).toEqual(layout.keys[0].legend)
    const exported = exportKle(result.layout)
    expect(exported.ok).toBe(false)
    expect(exported.issues).toContainEqual(expect.objectContaining({ code: 'kle.export.legend_newline_unrepresentable', entityId: 'key-5', severity: 'error' }))
    assertTomlStable(result.layout)
  })

  it('keeps KLE declared loss warnings after lifecycle operations', () => {
    const layout = runLayout()
    layout.groups = [{ id: 'g', name: 'Group', color: '#123456' }]
    layout.tags = [{ id: 't', name: 'Tag', color: '#123456' }]
    layout.keys[0].groupId = 'g'
    layout.keys[0].tagIds = ['t']
    layout.editor.snapMode = 'free'
    const result = duplicate(layout)
    const exported = exportKle(result.layout)
    expect(exported.ok).toBe(true)
    expect(exported.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: 'kle.export.groups_loss', severity: 'warning' }),
      expect.objectContaining({ code: 'kle.export.tags_loss', severity: 'warning' }),
      expect.objectContaining({ code: 'kle.export.editor_settings_loss', severity: 'warning' }),
    ]))
  })
})

describe('Lifecycle TomlRunHint remapping and stable export', () => {
  it.each(['row', '-row', 'column', '-column'] as const)('remaps an entire %s run, retaining mm pitch and direction', direction => {
    const layout = runLayout(direction)
    const result = duplicate(layout)
    expect(result.layout.tomlRunHints).toEqual([
      layout.tomlRunHints![0],
      { keyIds: ['key-5', 'key-6', 'key-7', 'key-8'], direction, sourceOrder: 8, pitchUnit: 'mm' },
    ])
    const bounds = computeSelectionBounds(layout.keys)!
    expect(result.layout.keys.slice(4).map(key => key.position)).toEqual(layout.keys.map(key => ({ x: key.position.x + (bounds.maxX - bounds.minX), y: key.position.y })))
    const text = assertTomlStable(result.layout)
    expect(text).toContain('pitch = "17mm"')
  })

  it.each([{ selection: ['key-1'] }, { selection: ['key-1', 'key-2'] }, { selection: ['key-1', 'key-2', 'key-3'] }])('does not invent a copied Hint for partial Run %j', ({ selection }) => {
    const layout = runLayout()
    const payload = copyKeysPayload(layout, selection)!
    expect(payload.runHints).toEqual([])
    const result = duplicate(layout, selection)
    expect(result.layout.tomlRunHints).toEqual(layout.tomlRunHints)
    assertTomlStable(result.layout)
  })

  it('copies Hint candidates at Copy time rather than reading subsequently changed source', () => {
    const layout = runLayout()
    const session = createLifecycleSession(layout)
    setClipboardPayload(session, copyKeysPayload(layout, layout.keys.map(key => key.id)))
    layout.keys[1].position.y = 80
    layout.tomlRunHints = undefined
    const prepared = preparePaste(layout, session)!
    const result = commitDocument(layout, createHistory(), prepared.operation)
    if (result.status === 'committed') acceptPaste(session, prepared)
    expect(result.layout.tomlRunHints).toEqual([{ keyIds: ['key-5', 'key-6', 'key-7', 'key-8'], direction: 'row', sourceOrder: 0, pitchUnit: 'mm' }])
    expect(result.layout.keys[5].position.y).toBe(-.35)
    assertTomlStable(result.layout)
  })

  it('revalidates remapped candidates and falls back without changing copied geometry', () => {
    const layout = runLayout()
    layout.keys[1].position.y = 10
    layout.keys[2].position.x += .2
    const result = duplicate(layout)
    // The unrelated source Hint remains untouched; the invalid copied candidate is discarded.
    expect(result.layout.tomlRunHints).toEqual(layout.tomlRunHints)
    const bounds = computeSelectionBounds(layout.keys)!
    expect(result.layout.keys.slice(4).map(key => key.position)).toEqual(layout.keys.map(key => ({ x: key.position.x + (bounds.maxX - bounds.minX), y: key.position.y })))
    assertTomlStable(result.layout)
  })

  it('assigns deterministic copied sourceOrder by final Key order without rewriting existing hints', () => {
    const layout = runLayout()
    const next = structuredClone(layout.keys).map((key, i) => ({ ...key, id: `key-${i + 5}`, position: { x: key.position.x, y: 3 } }))
    layout.keys.push(...next)
    layout.tomlRunHints = [
      { keyIds: next.map(key => key.id), sourceOrder: 20, direction: 'row' },
      { keyIds: layout.keys.slice(0, 4).map(key => key.id), sourceOrder: 3, direction: 'row', pitchUnit: 'mm' },
    ]
    const result = duplicate(layout, [...layout.keys].reverse().map(key => key.id))
    expect(result.layout.tomlRunHints?.slice(0, 2)).toEqual(layout.tomlRunHints)
    expect(result.layout.tomlRunHints?.slice(2)).toEqual([
      { keyIds: ['key-9', 'key-10', 'key-11', 'key-12'], sourceOrder: 21, direction: 'row', pitchUnit: 'mm' },
      { keyIds: ['key-13', 'key-14', 'key-15', 'key-16'], sourceOrder: 22, direction: 'row' },
    ])
    expect(duplicate(layout).layout.tomlRunHints).toEqual(result.layout.tomlRunHints)
    assertTomlStable(result.layout)
  })

  it.each(['key-1', 'key-2', 'key-4'])('lets existing revalidation discard an affected deleted-member Hint (%s)', id => {
    const layout = runLayout()
    const result = commitDocument(layout, createHistory(), deleteKeys([id]))
    expect(result.layout.tomlRunHints).toBeUndefined()
    const undone = undoDocument(result.history, result.layout)
    expect(undone.layout.tomlRunHints).toEqual(layout.tomlRunHints)
    assertTomlStable(result.layout)
  })

  it('does not touch an unrelated Hint when deleting other Keys', () => {
    const layout = runLayout()
    layout.keys.push(createDefaultKey({ id: 'key-10', position: { x: 20, y: 0 }, primary: { width: 1, height: 1 } }))
    const result = commitDocument(layout, createHistory(), deleteKeys(['key-10']))
    expect(result.layout.tomlRunHints).toEqual(layout.tomlRunHints)
  })
})
