import { describe, expect, it, vi } from 'vitest'
import { createDefaultGroup, createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { ImageExportSettings } from '../../../core/rendering/imageExport'
import type { LegendFontRenderSpec } from '../../../core/rendering/types'
import { createImageExportSession } from './imageExportSession'
import type { ImageExportRequest, ImageExportState } from './imageExportSession'
import type { SvgImageExportResult } from './svgImageExport'
import { LEGEND_FONT_PRESETS, resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'

// Neo Retro's definition, which stays while the Playground does not offer it (NEO_RETRO_ENABLED):
// resolveLegendFontPreset('neo-retro') gives Neutral then.
const neoRetro = LEGEND_FONT_PRESETS.find(font => font.id === 'neo-retro')!

const settings: ImageExportSettings = { padding: .5, background: 'document', showGroups: true, showLegends: true,
  groupOpacity: .25, showTitleInImage: false, showAuthorInImage: false }
const font: LegendFontRenderSpec = { fontFamily: 'Font A, sans-serif', fontWeight: 400, fontStyle: 'normal', ascentEm: .905, descentEm: .212 }
const request = (overrides: Partial<ImageExportRequest> = {}): ImageExportRequest => ({ format: 'svg', settings, font,
  fontPreset: resolveLegendFontPreset('neutral'), ...overrides })
function snapshot(revision = 1) {
  const layout = createDefaultLayout({ name: 'Image' })
  const key = createDefaultKey({ id: 'k', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
  key.legend.text['top-left'] = 'A'
  layout.keys = [key]
  return { layout, revision }
}
function result(url: string): SvgImageExportResult {
  const blob = new Blob(['<svg/>'], { type: 'image/svg+xml' })
  return { blob, svgText: '<svg/>', previewUrl: url, bounds: { artwork: { minX: 0, minY: 0, maxX: 1, maxY: 1 },
    viewBox: { minX: -.5, minY: -.5, maxX: 1.5, maxY: 1.5 }, width: 256, height: 256 }, hasText: false, issues: [] }
}

describe('image export async candidate lifetime', () => {
  it('ignores and releases late A after B wins', async () => {
    const resolvers: ((value: SvgImageExportResult) => void)[] = []
    const generate = vi.fn(() => new Promise<SvgImageExportResult>(resolve => resolvers.push(resolve)))
    const release = vi.fn()
    let state: ImageExportState | undefined
    const controller = createImageExportSession({}, () => true, value => { state = value }, generate, release)
    controller.generate(snapshot(1), request())
    controller.generate(snapshot(2), request({ settings: { ...settings, padding: 1 } }))
    resolvers[1](result('blob:b')); await Promise.resolve()
    resolvers[0](result('blob:a')); await Promise.resolve()
    expect(state?.candidate?.previewUrl).toBe('blob:b')
    expect(release).toHaveBeenCalledWith(expect.objectContaining({ previewUrl: 'blob:a' }))
  })

  it('rejects stale revision, settings, font and candidate generation at the output handler', async () => {
    let state: ImageExportState | undefined
    const controller = createImageExportSession({}, () => true, value => { state = value },
      async () => result('blob:ok'), vi.fn())
    controller.generate(snapshot(4), request()); await Promise.resolve(); await Promise.resolve()
    const generation = state!.candidate!.generation
    expect(controller.output(4, request(), generation)?.blob).toBe(state!.candidate!.blob)
    expect(controller.output(5, request(), generation)).toBeUndefined()
    expect(controller.output(4, request({ settings: { ...settings, padding: .25 } }), generation)).toBeUndefined()
    expect(controller.output(4, request({ font: { ...font, fontWeight: 700 } }), generation)).toBeUndefined()
    expect(controller.output(4, request({ format: 'png', dpi: 150 }), generation)).toBeUndefined()
    expect(controller.output(4, request(), generation + 1)).toBeUndefined()
  })

  it('does not give a candidate an unnecessary font dependency when legends are hidden', async () => {
    let state: ImageExportState | undefined
    const controller = createImageExportSession({}, () => true, value => { state = value },
      async () => result('blob:no-legend'), vi.fn())
    const hidden = { ...settings, showLegends: false }
    controller.generate(snapshot(6), request({ format: 'png', settings: hidden, dpi: 150,
      fontPreset: neoRetro })); await Promise.resolve(); await Promise.resolve()
    expect(state!.candidate!.fontIdentity).toBe('')
    expect(state!.candidate!.fontResourceIdentity).toBe('')
    expect(controller.output(6, request({ format: 'png', settings: hidden, dpi: 150,
      font: { ...font, fontFamily: 'Font B, sans-serif' }, fontPreset: resolveLegendFontPreset('neutral') }))?.blob)
      .toBe(state!.candidate!.blob)
  })

  it.each(['svg', 'png'] as const)('does not give out a %s whose group name is in another font, without any legend', async format => {
    let state: ImageExportState | undefined
    const controller = createImageExportSession({}, () => true, value => { state = value }, async () => result('blob:group'), vi.fn())
    const { layout } = snapshot()
    layout.groups = [createDefaultGroup('g', 'Fn')]
    layout.keys[0].groupId = 'g'
    const made = request({ format, settings: { ...settings, showLegends: false }, ...(format === 'png' ? { dpi: 150 as const } : {}) })
    controller.generate({ layout, revision: 1 }, made); await Promise.resolve(); await Promise.resolve()
    expect(state?.phase).toBe('result')
    expect(controller.output(1, made)).toBeDefined()
    expect(controller.output(1, { ...made, font: { ...font, fontFamily: 'Font B' }, fontPreset: resolveLegendFontPreset('pixel') })).toBeUndefined()
    expect(controller.output(1, { ...made, settings: { ...made.settings, showGroups: false } })).toBeUndefined()
  })

  it('releases candidates on invalidation and close and ignores completion after close', async () => {
    const release = vi.fn()
    let resolve!: (value: SvgImageExportResult) => void
    const controller = createImageExportSession({}, () => true, () => undefined,
      () => new Promise(value => { resolve = value }), release)
    controller.generate(snapshot(), request())
    controller.close()
    resolve(result('blob:late')); await Promise.resolve()
    expect(release).toHaveBeenCalledWith(expect.objectContaining({ previewUrl: 'blob:late' }))
    expect(controller.output(1, request())).toBeUndefined()
  })

  it('aborts A when B starts and binds PNG resolution and preset resource identity', async () => {
    const signals: AbortSignal[] = []
    let state: ImageExportState | undefined
    const controller = createImageExportSession({}, () => true, value => { state = value },
      async (_layout, _request, signal) => { signals.push(signal); return result('blob:' + signals.length) }, vi.fn())
    const png = request({ format: 'png', dpi: 72, fontPreset: resolveLegendFontPreset('pixel') })
    controller.generate(snapshot(8), png)
    controller.generate(snapshot(8), { ...png, dpi: 300 })
    await Promise.resolve(); await Promise.resolve()
    expect(signals[0].aborted).toBe(true)
    expect(state!.candidate).toMatchObject({ format: 'png', dpi: 300, fontResourceIdentity: 'pixel' })
    expect(controller.output(8, { ...png, dpi: 72 })).toBeUndefined()
    expect(controller.output(8, { ...png, dpi: 300 })?.blob).toBe(state!.candidate!.blob)
  })

  it('binds the validated Neo Retro Canvas Legend render method to the product candidate', async () => {
    let state: ImageExportState | undefined
    const controller = createImageExportSession({}, () => true, value => { state = value },
      async () => result('blob:neo'), vi.fn())
    const neo = request({ format: 'png', dpi: 150, fontPreset: neoRetro })
    controller.generate(snapshot(9), neo)
    await Promise.resolve(); await Promise.resolve()
    expect(state!.candidate).toMatchObject({ renderMethodIdentity: 'canvas-legend', fontResourceIdentity: 'neo-retro' })
    expect(controller.output(9, neo)?.blob).toBe(state!.candidate!.blob)
    expect(controller.output(9, { ...neo, fontPreset: resolveLegendFontPreset('neutral') })).toBeUndefined()
  })
})
