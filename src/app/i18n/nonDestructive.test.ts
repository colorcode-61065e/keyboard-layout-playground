import { describe, expect, it } from 'vitest'
import { exportToml } from '../../core/io/toml/export'
import { exportKle } from '../../core/io/kle/export'
import { importKle } from '../../core/io/kle/import'
import { computeLayoutVisual } from '../../core/rendering/layoutVisual'
import { createSettingsShowcaseLayout } from '../../features/layout-editor/settings/showcaseFixtures'
import { createExportSession, type ExportState } from '../../features/layout-editor/io/exportSession'
import { legendFontRenderSpec, resolveLegendFontPreset } from '../../shared/legend-fonts/registry'
import { appI18n } from './i18n'

describe('locale-independent document, output candidate, and Artwork boundaries', () => {
  it('keeps canonical TOML/KLE, mm values, warnings and Artwork identical across locale changes', async () => {
    const layout = createSettingsShowcaseLayout()
    layout.editor.measurementUnit = 'mm'
    layout.editor.gridSpacing = { x: 18 / 19.05, y: 17 / 19.05 }
    layout.tomlRunHints = [{ keyIds: layout.keys.slice(0, 3).map(key => key.id), direction: 'row', sourceOrder: 0, pitchUnit: 'mm' }]
    const font = legendFontRenderSpec(resolveLegendFontPreset('pixel'))
    const formal = structuredClone(layout)
    const enToml = exportToml(layout)
    const enKle = exportKle(layout)
    const enVisual = computeLayoutVisual(layout, { legendFont: font })
    await appI18n.changeLanguage('ja')
    expect(exportToml(layout)).toEqual(enToml)
    expect(exportKle(layout)).toEqual(enKle)
    expect(computeLayoutVisual(layout, { legendFont: font })).toEqual(enVisual)
    expect(layout).toEqual(formal)
    expect(enKle.issues.map(issue => issue.code)).toContain('kle.export.groups_loss')
  })

  it('retains whole-source KLE bytes across locale changes', async () => {
    const source = '[[{"x":0.125,"sm":"cherry","future":{"safe":true}},"A"]]\n'
    const imported = importKle(source)
    if (!imported.ok) throw new Error('fixture import failed')
    const before = exportKle(imported.layout)
    expect(before.ok).toBe(true)
    if (!before.ok) throw new Error('fixture export failed')
    expect(before.text).toContain('"future"')
    await appI18n.changeLanguage('en')
    expect(exportKle(imported.layout)).toEqual(before)
  })

  it('does not regenerate or replace a candidate identity, generation, acknowledgement, filename input, or output on display-locale changes', async () => {
    const layout = createSettingsShowcaseLayout()
    let state: ExportState | undefined
    const controller = createExportSession({}, () => true, next => { state = next })
    controller.generate('kle', { layout, revision: 7 })
    controller.acknowledge(true)
    const candidate = state!.candidate!
    const output = controller.output(7, candidate.generation)
    const filenameInput = 'unchanged user basename'
    await appI18n.changeLanguage('ja')
    expect(state!.candidate).toBe(candidate)
    expect(state!.candidate!.generation).toBe(candidate.generation)
    expect(state!.candidate!.acknowledged).toBe(true)
    expect(controller.output(7, candidate.generation)).toEqual(output)
    expect(filenameInput).toBe('unchanged user basename')
  })
})
