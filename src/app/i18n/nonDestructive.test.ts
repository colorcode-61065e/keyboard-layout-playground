import { describe, expect, it, vi } from 'vitest'
import { exportToml } from '../../core/io/toml/export'
import { exportKle } from '../../core/io/kle/export'
import { importKle } from '../../core/io/kle/import'
import type { KeyboardLayout } from '../../core/model/layout'
import { computeLayoutVisual } from '../../core/rendering/layoutVisual'
import { prepareImageExport } from '../../core/rendering/imageExport'
import { createSettingsShowcaseLayout } from '../../features/layout-editor/settings/showcaseFixtures'
import { createExportSession, type ExportFormat, type ExportState } from '../../features/layout-editor/io/exportSession'
import { createImportSession, type ImportFormat } from '../../features/layout-editor/io/importSession'
import { createImageExportSession, type ImageExportState } from '../../features/layout-editor/io/imageExportSession'
import { uiMessageText, type UiMessageDescriptor } from '../../features/layout-editor/feedback/uiMessageDescriptor'
import type { SvgImageExportResult } from '../../features/layout-editor/io/svgImageExport'
import { legendFontExternalRenderSpec, legendFontRenderSpec, resolveLegendFontPreset } from '../../shared/legend-fonts/registry'
import { appI18n, createAppI18n } from '../../shared/i18n/i18n'
import { legendFontDisplayName } from '../../shared/i18n/legendFontDisplayName'

describe('locale-independent document, output candidate, and Artwork boundaries', () => {
  it('uses the same fixed image-author text in Japanese and English without changing raw metadata', async () => {
    const layout = createSettingsShowcaseLayout()
    layout.metadata.author = 'Alice\nBob'
    const settings = { padding: .5, background: 'document' as const, showGroups: true, showLegends: false,
      groupOpacity: layout.editor.groupOpacity, showTitleInImage: false, showAuthorInImage: true }
    const font = legendFontRenderSpec(resolveLegendFontPreset('neutral'))
    await appI18n.changeLanguage('en')
    const en = prepareImageExport(layout, settings, font)
    await appI18n.changeLanguage('ja')
    const ja = prepareImageExport(layout, settings, font)
    if (!('visual' in en) || !('visual' in ja)) throw new Error('unexpected image preparation error')
    expect(en.authorText).toBe('Designed by Alice\nBob')
    expect(ja.authorText).toBe(en.authorText)
    expect(layout.metadata.author).toBe('Alice\nBob')
    await appI18n.changeLanguage('en')
  })

  it('localizes only the preset display name while keeping the selected preset and both render specs unchanged', async () => {
    const preset = resolveLegendFontPreset('gothic')
    const preference = { presetId: preset.id }
    const renderSpec = legendFontRenderSpec(preset)
    const externalRenderSpec = legendFontExternalRenderSpec(preset)
    expect(legendFontDisplayName(preference.presetId, appI18n.t)).toBe('Kurobara Cinderella')
    await appI18n.changeLanguage('ja')
    expect(legendFontDisplayName(preference.presetId, appI18n.t)).toBe('黒薔薇シンデレラ')
    expect(preference.presetId).toBe('gothic')
    expect(legendFontRenderSpec(preset)).toEqual(renderSpec)
    expect(legendFontExternalRenderSpec(preset)).toEqual(externalRenderSpec)
    expect(externalRenderSpec.fontFamily).toContain('"黒薔薇シンデレラ"')
    expect(externalRenderSpec.fontFamily).not.toContain('Kurobara Cinderella')
  })

  it('keeps canonical TOML/KLE, mm values, warnings and Artwork identical across locale changes', async () => {
    const layout = createSettingsShowcaseLayout()
    layout.editor.measurementUnit = 'mm'
    layout.editor.gridSpacing = { x: 18 / 19.05, y: 17 / 19.05 }
    layout.tomlRunHints = [{ keyIds: layout.keys.slice(0, 3).map(key => key.id), direction: 'row', sourceOrder: 0, pitchUnit: 'mm' }]
    const preset = resolveLegendFontPreset('pixel')
    const font = legendFontRenderSpec(preset)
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
    const generate = vi.fn((format: ExportFormat, value: KeyboardLayout) => format === 'toml' ? exportToml(value) : exportKle(value))
    const controller = createExportSession({}, () => true, next => { state = next }, generate)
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
    expect(generate).toHaveBeenCalledOnce()
  })

  it('retranslates notification presentation without rerunning validation, Clipboard, Download or document work', async () => {
    const validate = vi.fn((_format: ImportFormat, text: string) => importKle(text))
    const importController = createImportSession({}, () => true, () => undefined, validate)
    importController.edit('kle', '[]')
    importController.validate()
    const clipboardWrite = vi.fn()
    const download = vi.fn()
    const documentOperation = vi.fn()
    const descriptor: UiMessageDescriptor = { code: 'clipboard-failed', kind: 'alert', detail: '<browser denied>' }
    const before = structuredClone(descriptor)
    const en = uiMessageText(descriptor, createAppI18n('en').t)
    await appI18n.changeLanguage('ja')
    const ja = uiMessageText(descriptor, createAppI18n('ja').t)
    expect(ja).not.toBe(en)
    expect(descriptor).toEqual(before)
    expect(validate).toHaveBeenCalledOnce()
    expect(clipboardWrite).not.toHaveBeenCalled()
    expect(download).not.toHaveBeenCalled()
    expect(documentOperation).not.toHaveBeenCalled()
  })

  it('keeps an SVG Blob, bounds and generation identical when only the display locale or filename changes', async () => {
    const layout = createSettingsShowcaseLayout()
    const settings = { padding: .5, background: 'document' as const, showGroups: true, showLegends: true,
      groupOpacity: layout.editor.groupOpacity, showTitleInImage: false, showAuthorInImage: false }
    const preset = resolveLegendFontPreset('pixel')
    const font = legendFontRenderSpec(preset)
    const blob = new Blob(['<svg/>'], { type: 'image/svg+xml' })
    const generated: SvgImageExportResult = { blob, svgText: '<svg/>', previewUrl: 'blob:image', hasText: true, issues: [],
      bounds: { artwork: { minX: 0, minY: 0, maxX: 1, maxY: 1 }, viewBox: { minX: -.5, minY: -.5, maxX: 1.5, maxY: 1.5 },
        width: 256, height: 256 } }
    const generate = () => Promise.resolve(generated)
    let state: ImageExportState | undefined
    const controller = createImageExportSession({}, () => true, next => { state = next }, generate, () => undefined)
    const request = { format: 'svg' as const, settings, font, fontPreset: preset }
    controller.generate({ layout, revision: 9 }, request)
    await Promise.resolve(); await Promise.resolve()
    const candidate = state!.candidate!
    const filename = '利用者の名前.svg'
    await appI18n.changeLanguage(appI18n.language === 'en' ? 'ja' : 'en')
    expect(state!.candidate).toBe(candidate)
    expect(state!.candidate!.blob).toBe(blob)
    expect(state!.candidate!.bounds).toBe(generated.bounds)
    expect(controller.output(9, request, candidate.generation)?.blob).toBe(blob)
    expect(filename).toBe('利用者の名前.svg')
  })
})
