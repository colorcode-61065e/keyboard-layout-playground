import { describe, expect, it } from 'vitest'
import { commitDocument } from '../../../core/editor/documentTransaction'
import { createHistory, redoDocument, undoDocument } from '../../../core/editor/history'
import { exportToml } from '../../../core/io/toml/export'
import { importToml } from '../../../core/io/toml/import'
import { exportKle } from '../../../core/io/kle/export'
import { parseMeasurement } from '../inspector/measurement'
import { setEditorSetting, setGridSpacing } from './editorSettingsOperations'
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
})
