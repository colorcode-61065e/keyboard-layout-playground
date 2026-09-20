import { describe, expect, it } from 'vitest'
import { commitDocument } from '../../../core/editor/documentTransaction'
import { createHistory, redoDocument, undoDocument } from '../../../core/editor/history'
import { exportToml } from '../../../core/io/toml/export'
import { importToml } from '../../../core/io/toml/import'
import { exportKle } from '../../../core/io/kle/export'
import { importKle } from '../../../core/io/kle/import'
import { parseMeasurement } from '../inspector/measurement'
import { setEditorSetting, setGridSpacing, setLayoutBackgroundColor, setLayoutMetadata } from './editorSettingsOperations'
import { createSettingsShowcaseLayout } from './showcaseFixtures'

describe('Formal Editor Settings transactions', () => {
  it('changes units without converting geometry or stored grid values / compatibility hints', () => {
    const source = createSettingsShowcaseLayout()
    source.tomlRunHints = []
    source.kleRoundTrip = { originalRows: [['A']] }
    const result = commitDocument(source, createHistory(), setEditorSetting('measurementUnit', 'mm'))
    expect(result.status).toBe('committed')
    expect(result.layout.keys).toEqual(source.keys)
    expect(result.layout.editor.gridSpacing).toEqual(source.editor.gridSpacing)
    expect(result.layout.tomlRunHints).toEqual(source.tomlRunHints)
    expect(result.layout.kleRoundTrip).toEqual(source.kleRoundTrip)
    expect(source.editor.measurementUnit).toBe('u')
  })
  it('commits X/Y separately without quantizing 0.125u or mm input', () => {
    let layout = createSettingsShowcaseLayout()
    let history = createHistory()
    for (const [axis, text, unit, expected] of [
      ['x', '.125', 'u', .125], ['x', '18', 'mm', 18 / 19.05], ['y', '17', 'mm', 17 / 19.05],
    ] as const) {
      const parsed = parseMeasurement(text, unit)
      if (!parsed.ok) throw Error('Unexpected parse failure')
      const previousOther = layout.editor.gridSpacing[axis === 'x' ? 'y' : 'x']
      const result = commitDocument(layout, history, setGridSpacing(axis, parsed.valueU))
      expect(result.status).toBe('committed')
      expect(result.layout.editor.gridSpacing[axis]).toBe(parsed.valueU)
      expect(result.layout.editor.gridSpacing[axis]).toBeCloseTo(expected, 14)
      expect(result.layout.editor.gridSpacing[axis === 'x' ? 'y' : 'x']).toBe(previousOther)
      layout = result.layout; history = result.history
    }
    expect(history.past).toHaveLength(3)
  })
  it.each([.0499, 0, -1, NaN, Infinity])('blocks invalid grid spacing %s', value => {
    const layout = createSettingsShowcaseLayout(), history = createHistory()
    const result = commitDocument(layout, history, setGridSpacing('x', value))
    expect(result.status).toBe('rejected')
    expect(result.layout).toBe(layout)
    expect(result.history).toBe(history)
  })
  it.each(['relative-grid', 'free', 'grid'] as const)('uses existing snap mode %s', value => {
    const layout = createSettingsShowcaseLayout()
    const result = commitDocument(layout, createHistory(), setEditorSetting('snapMode', value))
    expect(result.layout.editor.snapMode).toBe(value)
    expect(result.status).toBe(value === 'grid' ? 'noop' : 'committed')
  })
  it('shares History, preserves redo on no-op and round-trips all settings through TOML', () => {
    const source = createSettingsShowcaseLayout()
    let layout = source, history = createHistory()
    for (const operation of [setGridSpacing('x', .125), setEditorSetting('measurementUnit', 'mm'),
      setEditorSetting('snapMode', 'relative-grid'), setEditorSetting('showGrid', false),
      setEditorSetting('showGroups', false), setEditorSetting('groupOpacity', .7)]) {
      const result = commitDocument(layout, history, operation)
      expect(result.status).toBe('committed')
      layout = result.layout; history = result.history
    }
    expect(history.past).toHaveLength(6)
    const changed = layout
    const exported = exportToml(layout)
    expect(exported.ok).toBe(true)
    if (!exported.ok) throw Error('Export failed')
    expect(exported.text).not.toContain('legendFont')
    const imported = importToml(exported.text)
    if (!imported.ok) throw Error('Import failed')
    expect(imported.layout.editor).toEqual(layout.editor)
    for (let i = 0; i < 6; i++) ({ layout, history } = undoDocument(history, layout))
    expect(layout).toEqual(source)
    const noop = commitDocument(layout, history, setEditorSetting('showGrid', true))
    expect(noop.status).toBe('noop')
    expect(noop.history).toBe(history)
    for (let i = 0; i < 6; i++) ({ layout, history } = redoDocument(history, layout))
    expect(layout).toEqual(changed)
    expect(exportKle(layout).issues.some(issue => issue.code === 'kle.export.editor_settings_loss')).toBe(true)
  })
  it.each([-1, 1.001, NaN, Infinity])('rejects invalid opacity %s', value => {
    expect(commitDocument(createSettingsShowcaseLayout(), createHistory(), setEditorSetting('groupOpacity', value)).status).toBe('rejected')
  })
  it('retains zero color strength while groups are hidden and shown again', () => {
    let layout = createSettingsShowcaseLayout()
    let history = createHistory()
    for (const operation of [setEditorSetting('groupOpacity', 0), setEditorSetting('showGroups', false),
      setEditorSetting('showGroups', true)]) {
      const result = commitDocument(layout, history, operation)
      expect(result.status).toBe('committed')
      layout = result.layout
      history = result.history
      expect(layout.editor.groupOpacity).toBe(0)
    }
    expect(layout.editor.showGroups).toBe(true)
    expect(history.past).toHaveLength(3)
  })
  it('retains unrelated Warning values when a valid setting commits', () => {
    const layout = createSettingsShowcaseLayout()
    layout.keys[0].legend.defaultSize = 2.5
    layout.keys[0].legend.defaultColor = 'invalid-color'
    const result = commitDocument(layout, createHistory(), setEditorSetting('showGrid', false))
    expect(result.status).toBe('committed')
    expect(result.layout.keys[0].legend.defaultSize).toBe(2.5)
    expect(result.issues.some(issue => issue.severity === 'warning')).toBe(true)
  })

  it('changes only Formal appearance, preserves source and hints, and round-trips background through History/TOML/KLE', () => {
    const source = createSettingsShowcaseLayout()
    source.tomlRunHints = [{ keyIds: source.keys.slice(0, 2).map(key => key.id), direction: 'row', sourceOrder: 0 }]
    source.kleRoundTrip = { originalRows: [{ backcolor: source.appearance.backgroundColor, custom: true }, ['A']] }
    const before = structuredClone(source)
    const changed = commitDocument(source, createHistory(), setLayoutBackgroundColor('#123456'))
    expect(changed.status).toBe('committed')
    expect(changed.layout.appearance.backgroundColor).toBe('#123456')
    expect(changed.layout.keys).toEqual(before.keys)
    expect(changed.layout.editor).toEqual(before.editor)
    expect(changed.layout.tomlRunHints).toEqual(before.tomlRunHints)
    expect(changed.layout.kleRoundTrip).toEqual(before.kleRoundTrip)
    expect(changed.history.past).toHaveLength(1)
    const toml = exportToml(changed.layout)
    expect(toml.ok && toml.text).toContain('background_color = "#123456"')
    const kleCompatible = structuredClone(changed.layout)
    kleCompatible.keys.forEach(key => {
      if (key.legend.text.center?.includes('\n')) key.legend.text.center = key.legend.text.center.replace('\n', ' ')
    })
    const kle = exportKle(kleCompatible)
    expect(kle.ok && kle.text).toContain('"backcolor": "#123456"')
    const undone = undoDocument(changed.history, changed.layout)
    expect(undone.layout).toEqual(before)
    expect(redoDocument(undone.history, undone.layout).layout).toEqual(changed.layout)
  })

  it('keeps invalid raw background as a Warning and preserves the redo branch on a same-value no-op', () => {
    const source = createSettingsShowcaseLayout()
    const invalid = commitDocument(source, createHistory(), setLayoutBackgroundColor('raw invalid color'))
    expect(invalid.status).toBe('committed')
    expect(invalid.layout.appearance.backgroundColor).toBe('raw invalid color')
    expect(invalid.issues).toContainEqual(expect.objectContaining({ severity: 'warning', path: 'appearance.backgroundColor' }))
    const undone = undoDocument(invalid.history, invalid.layout)
    expect(undone.history.future).toHaveLength(1)
    const noop = commitDocument(undone.layout, undone.history, setLayoutBackgroundColor(source.appearance.backgroundColor))
    expect(noop.status).toBe('noop')
    expect(noop.history).toBe(undone.history)
    expect(noop.history.future).toHaveLength(1)
  })

  it('invalidates KLE whole-source reuse on background change and restores it after Undo', () => {
    const original = '[{"backcolor":"#E8E8E8","name":"Original spacing"},["A"]]\n'
    const imported = importKle(original)
    expect(imported.ok).toBe(true)
    if (!imported.ok) return
    const baseline = exportKle(imported.layout)
    expect(baseline.ok).toBe(true)
    const changed = commitDocument(imported.layout, createHistory(), setLayoutBackgroundColor('#102030'))
    expect(changed.status).toBe('committed')
    const changedExport = exportKle(changed.layout)
    expect(changedExport.ok && changedExport.text).not.toBe(original)
    expect(changedExport.ok && changedExport.text).toContain('"backcolor": "#102030"')
    const undone = undoDocument(changed.history, changed.layout)
    expect(exportKle(undone.layout)).toMatchObject({ ok: true, text: baseline.ok ? baseline.text : '' })
  })

  it('commits raw name and optional author independently while preserving description, source, hints, and geometry', () => {
    const source = createSettingsShowcaseLayout()
    source.metadata = { name: 'Old', author: 'Before', description: 'Keep description' }
    source.tomlRunHints = [{ keyIds: [source.keys[0].id], direction: 'row', sourceOrder: 0 }]
    source.kleRoundTrip = { originalRows: [{ name: 'Old', author: 'Before', notes: 'keep' }, ['A']] }
    const before = structuredClone(source)
    const rawName = '  日本語\n<title> \\n literal  '
    const named = commitDocument(source, createHistory(), setLayoutMetadata('name', rawName))
    expect(named.status).toBe('committed')
    expect(named.layout.metadata).toEqual({ name: rawName, author: 'Before', description: 'Keep description' })
    expect(named.layout.keys).toEqual(before.keys)
    expect(named.layout.appearance).toEqual(before.appearance)
    expect(named.layout.editor).toEqual(before.editor)
    expect(named.layout.tomlRunHints).toEqual(before.tomlRunHints)
    expect(named.layout.kleRoundTrip).toEqual(before.kleRoundTrip)
    const cleared = commitDocument(named.layout, named.history, setLayoutMetadata('author', ''))
    expect(cleared.status).toBe('committed')
    expect(Object.hasOwn(cleared.layout.metadata, 'author')).toBe(false)
    expect(cleared.history.past).toHaveLength(2)
    const toml = exportToml(cleared.layout)
    expect(toml.ok && toml.text).toContain('name = "  日本語\\n<title> \\\\n literal  "')
    expect(toml.ok && toml.text).not.toContain('author =')
    const restored = undoDocument(cleared.history, cleared.layout)
    expect(restored.layout.metadata.author).toBe('Before')
    expect(undoDocument(restored.history, restored.layout).layout).toEqual(before)
  })

  it('keeps whitespace-only metadata and the redo branch on semantic no-op', () => {
    const source = createSettingsShowcaseLayout()
    const changed = commitDocument(source, createHistory(), setLayoutMetadata('author', '   '))
    expect(changed.layout.metadata.author).toBe('   ')
    const undone = undoDocument(changed.history, changed.layout)
    const noop = commitDocument(undone.layout, undone.history, setLayoutMetadata('name', source.metadata.name))
    expect(noop.status).toBe('noop')
    expect(noop.history.future).toHaveLength(1)
  })

  it('invalidates KLE source reuse for metadata and restores it after Undo', () => {
    const original = '[{"name":"Original","author":"Author"},["A"]]\n'
    const imported = importKle(original)
    expect(imported.ok).toBe(true)
    if (!imported.ok) return
    const baseline = exportKle(imported.layout)
    const changed = commitDocument(imported.layout, createHistory(), setLayoutMetadata('name', 'Changed'))
    expect(changed.status).toBe('committed')
    expect(exportKle(changed.layout)).toMatchObject({ ok: true })
    expect((exportKle(changed.layout) as { text?: string }).text).not.toBe(baseline.ok ? baseline.text : '')
    const undone = undoDocument(changed.history, changed.layout)
    expect(exportKle(undone.layout)).toMatchObject({ ok: true, text: baseline.ok ? baseline.text : '' })
  })
})
