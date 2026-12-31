// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { createDefaultGroup, createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { createInitialImageExportSettings } from '../../../core/rendering/imageExport'
import type { PngDpi } from '../../../core/rendering/imageExport'
import { LEGEND_FONT_PRESETS, resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'
import { legendFontSliceSet, parseUnicodeRange, rangesHave } from '../../../shared/legend-fonts/slices'
import { canvasToPngBlob, generatePngImage, pngLegendFontFiles, preflightPngImage } from './pngImageExport'
import { ImageExportFailure } from './svgImageExport'
import type { generateSvgImage } from './svgImageExport'
import { TINY_PNG } from '../../../core/rendering/fixtures/tinyPng'

// Neo Retro's definition, which stays while the Playground does not offer it (NEO_RETRO_ENABLED):
// resolveLegendFontPreset('neo-retro') gives Neutral then.
const neoRetro = LEGEND_FONT_PRESETS.find(font => font.id === 'neo-retro')!

function fixture(text = 'A') {
  const layout = createDefaultLayout({ name: 'PNG' })
  const key = createDefaultKey({ id: 'key', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
  key.legend.text.center = text
  layout.keys = [key]
  return layout
}

describe('PNG product browser boundary', () => {
  const fakeSvg = () => ({ blob: new Blob(['svg'], { type: 'image/svg+xml' }), svgText: '<svg/>', previewUrl: 'blob:svg',
    bounds: { artwork: { minX: 0, minY: 0, maxX: 1, maxY: 1 }, viewBox: { minX: 0, minY: 0, maxX: 1, maxY: 1 },
      width: 128, height: 128 }, hasText: false, issues: [] })
  const noLegend = (layout: ReturnType<typeof fixture>) => ({ ...createInitialImageExportSettings(layout), showLegends: false })
  const image = (decode: () => Promise<void>, width = 128, height = 128) => ({ decode, naturalWidth: width,
    naturalHeight: height, set src(_value: string) {} }) as HTMLImageElement
  const canvas = (context: CanvasRenderingContext2D | null, blob = new Blob([TINY_PNG], { type: 'image/png' })) => ({
    width: 0, height: 0, getContext: () => context, toBlob: (callback: BlobCallback) => callback(blob),
  }) as unknown as HTMLCanvasElement

  it('rejects a throwing encoder and a non-PNG Blob without substituting output', async () => {
    const throwing = { toBlob: () => { throw new DOMException('blocked', 'SecurityError') } } as unknown as HTMLCanvasElement
    await expect(canvasToPngBlob(throwing, 150)).rejects.toMatchObject({
      issues: [expect.objectContaining({ code: 'image.png_blob_failed' })],
    })
    const wrong = { toBlob: (callback: BlobCallback) => callback(new Blob(['x'], { type: 'image/jpeg' })) } as unknown as HTMLCanvasElement
    await expect(canvasToPngBlob(wrong, 150)).rejects.toMatchObject({
      issues: [expect.objectContaining({ code: 'image.png_blob_failed' })],
    })
    const broken = { toBlob: (callback: BlobCallback) => callback(new Blob(['png'], { type: 'image/png' })) } as unknown as HTMLCanvasElement
    await expect(canvasToPngBlob(broken, 150)).rejects.toMatchObject({
      issues: [expect.objectContaining({ code: 'image.png_blob_failed' })],
    })
  })

  it('rejects unsupported resolution and an oversized raster before fetch or DOM allocation', async () => {
    const layout = fixture()
    const settings = createInitialImageExportSettings(layout)
    expect(() => preflightPngImage(layout, settings, resolveLegendFontPreset('neutral'), 96 as PngDpi))
      .toThrow(expect.objectContaining({ issues: [expect.objectContaining({ code: 'image.invalid_resolution' })] }))
    layout.keys[0].shape.primary.width = 200
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const createSpy = vi.spyOn(document, 'createElement')
    await expect(generatePngImage(layout, settings, resolveLegendFontPreset('neutral'), 72))
      .rejects.toMatchObject({ issues: [expect.objectContaining({ code: 'image.png_size_limit', values: expect.objectContaining({
        maxLongEdge: 8192, maxPixels: 16_000_000,
      }) })] })
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(createSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
    createSpy.mockRestore()
  })

  it('rejects an invalid font response before measurement and distinguishes it from supported glyph fallback', async () => {
    const layout = fixture('日本語 ♡')
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, status: 200,
      arrayBuffer: async () => new TextEncoder().encode('not-woff2').buffer } as Response)
    const createSpy = vi.spyOn(document, 'createElement')
    await expect(generatePngImage(layout, createInitialImageExportSettings(layout),
      resolveLegendFontPreset('modern'), 150)).rejects.toMatchObject({
      issues: [expect.objectContaining({ code: 'image.font_response_invalid' })],
    })
    expect(createSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
    createSpy.mockRestore()
  })

  it('selects the validated Canvas Legend product path only when visible Neo Retro key legend text requires it', () => {
    const layout = fixture('A')
    const settings = createInitialImageExportSettings(layout)
    expect(preflightPngImage(layout, settings, neoRetro, 150))
      .toMatchObject({ usesLegendFont: true, renderMethod: 'canvas-legend' })
    expect(preflightPngImage(layout, settings, resolveLegendFontPreset('neutral'), 150))
      .toMatchObject({ usesLegendFont: true, renderMethod: 'embedded-svg' })
    expect(preflightPngImage(layout, { ...settings, showLegends: false },
      neoRetro, 150).usesLegendFont).toBe(false)
    layout.keys[0].legend.text.center = ''
    expect(preflightPngImage(layout, settings, neoRetro, 150).usesLegendFont).toBe(false)
    layout.keys[0].legend.text.center = '\n'
    expect(preflightPngImage(layout, settings, neoRetro, 150).usesLegendFont).toBe(false)
    layout.metadata.name = 'Neo metadata 日本語'
    const metadataOnly = { ...settings, showTitleInImage: true }
    expect(preflightPngImage(layout, metadataOnly, neoRetro, 150))
      .toMatchObject({ usesLegendFont: false, renderMethod: 'none' })
  })

  it.each(LEGEND_FONT_PRESETS)('$id: draws a group name in its font without any legend', preset => {
    const layout = fixture('')
    layout.groups = [createDefaultGroup('g', '修飾 ♡')]
    layout.keys[0].groupId = 'g'
    const settings = { ...createInitialImageExportSettings(layout), showGroups: true }
    for (const showLegends of [true, false]) {
      const shown = preflightPngImage(layout, { ...settings, showLegends }, preset, 150)
      expect(shown).toMatchObject({ usesLegendFont: true, renderMethod: preset.id === 'neo-retro' ? 'canvas-legend' : 'embedded-svg' })
      expect(shown.legendText).toContain('修飾 ♡')
    }
    expect(preflightPngImage(layout, { ...settings, showGroups: false }, preset, 150)).toMatchObject({ usesLegendFont: false, renderMethod: 'none' })
  })

  it('embeds the font of a group name, and Neutral for what it lacks, without any legend', async () => {
    const layout = fixture('')
    layout.groups = [createDefaultGroup('g', 'Fn ♡')]
    layout.keys[0].groupId = 'g'
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => ({ ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode('wOF2').buffer }) as Response)
    const generateSvg = vi.fn<typeof generateSvgImage>(async () => { throw new Error('far enough') })
    const electric = resolveLegendFontPreset('electric')
    await expect(generatePngImage(layout, { ...createInitialImageExportSettings(layout), showGroups: true, showLegends: false }, electric, 150, { generateSvg })).rejects.toThrow('far enough')
    const rules = generateSvg.mock.calls[0][3]!.embeddedStyle!.split('\n').map(rule => parseUnicodeRange(rule.match(/unicode-range:([^;]+);/)![1]))
    expect(rules.some(ranges => rangesHave(ranges, 0x46) && !rangesHave(ranges, 0x2661))).toBe(true)
    expect(rules).toContainEqual([[0x2661, 0x2661]])
    fetchSpy.mockRestore()
  })

  it('routes visible Neo Retro legends through the shared Canvas product generator without fetching font binary', async () => {
    const layout = fixture('Neo 日本語')
    const settings = { ...createInitialImageExportSettings(layout), showTitleInImage: true, showAuthorInImage: true }
    layout.metadata.author = 'Alice\nBob'
    const result = { blob: new Blob(['png'], { type: 'image/png' }), previewUrl: 'blob:neo-product',
      bounds: { artwork: { minX: 0, minY: 0, maxX: 1, maxY: 1 }, viewBox: { minX: 0, minY: 0, maxX: 1, maxY: 1 },
        width: 128, height: 128 }, hasText: true, issues: [], dpi: 150 as const, mimeType: 'image/png' as const,
      loadedFace: 'Legend Kaisotai Next UP B 600 normal' }
    const generateCanvasLegend = vi.fn(async () => result)
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    await expect(generatePngImage(layout, settings, neoRetro, 150,
      { generateCanvasLegend })).resolves.toBe(result)
    expect(generateCanvasLegend).toHaveBeenCalledWith(layout, settings, expect.objectContaining({ id: 'neo-retro' }),
      150, expect.objectContaining({ timeoutMs: 10000 }))
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('distinguishes font decode, resource SVG decode and missing Canvas context failures', async () => {
    const layout = fixture()
    const settings = noLegend(layout)
    const preset = resolveLegendFontPreset('neutral')
    const fontFailure = new ImageExportFailure([{ severity: 'error', code: 'image.font_decode_failed', path: 'font',
      message: 'Font decode failed.' }])
    await expect(generatePngImage(layout, settings, preset, 150, { generateSvg: async () => { throw fontFailure } }))
      .rejects.toBe(fontFailure)

    const revokeDecode = vi.fn()
    await expect(generatePngImage(layout, settings, preset, 150, { generateSvg: async () => fakeSvg(),
      createImage: () => image(async () => { throw Error('decode') }), revokeObjectUrl: revokeDecode }))
      .rejects.toMatchObject({ issues: [expect.objectContaining({ code: 'image.decode_failed' })] })
    expect(revokeDecode).toHaveBeenCalledWith('blob:svg')

    await expect(generatePngImage(layout, settings, preset, 150, { generateSvg: async () => fakeSvg(),
      createImage: () => image(async () => undefined), createCanvas: () => canvas(null), revokeObjectUrl: vi.fn() }))
      .rejects.toMatchObject({ issues: [expect.objectContaining({ code: 'image.canvas_unavailable' })] })
  })

  it('distinguishes final PNG decode and dimension mismatch and revokes both temporary URLs', async () => {
    const layout = fixture()
    const settings = noLegend(layout)
    const preset = resolveLegendFontPreset('neutral')
    const context = { drawImage: vi.fn() } as unknown as CanvasRenderingContext2D
    const revoked = vi.fn()
    let images = [image(async () => undefined), image(async () => { throw Error('png decode') })]
    await expect(generatePngImage(layout, settings, preset, 150, { generateSvg: async () => fakeSvg(),
      createImage: () => images.shift()!, createCanvas: () => canvas(context), createObjectUrl: () => 'blob:png',
      revokeObjectUrl: revoked })).rejects.toMatchObject({
      issues: [expect.objectContaining({ code: 'image.png_decode_failed' })],
    })
    expect(revoked).toHaveBeenCalledWith('blob:png')
    expect(revoked).toHaveBeenCalledWith('blob:svg')

    images = [image(async () => undefined), image(async () => undefined, 127, 128)]
    await expect(generatePngImage(layout, settings, preset, 150, { generateSvg: async () => fakeSvg(),
      createImage: () => images.shift()!, createCanvas: () => canvas(context), createObjectUrl: () => 'blob:png-2',
      revokeObjectUrl: vi.fn() })).rejects.toMatchObject({
      issues: [expect.objectContaining({ code: 'image.png_dimension_mismatch' })],
    })
  })
})

describe('Legend Font files embedded in a PNG', () => {
  const names = (parts: Awaited<ReturnType<typeof pngLegendFontFiles>>) =>
    parts.map(part => [part.preset.id, part.files.map(file => file.url.split('/').at(-1)!.replace(/\.[0-9a-f]{10}\.woff2$|-400-normal\.woff2$/, ''))])

  it('takes only the slices holding the characters drawn, and the slice with the space', async () => {
    expect(names(await pngLegendFontFiles(resolveLegendFontPreset('modern'), 'Esc'))).toEqual([['modern', ['latin']]])
    // Kana only: the latin slice, with the space, still comes along for the baseline.
    expect(names(await pngLegendFontFiles(resolveLegendFontPreset('modern'), 'かな'))).toEqual([['modern', ['119', 'latin']]])
  })

  it('draws the characters a preset lacks from Neutral\'s shared slices, and only then', async () => {
    // M PLUS 1p has no 鷗; no font has 靐, which stays with sans-serif.
    expect(names(await pngLegendFontFiles(resolveLegendFontPreset('modern'), 'A鷗靐'))).toEqual([
      ['modern', ['latin']], ['neutral', ['noto-sans-jp-6']]])
    expect(names(await pngLegendFontFiles(resolveLegendFontPreset('modern'), 'A鬱'))).toEqual([['modern', expect.any(Array)]])
  })

  it('uses Neutral\'s own file for what @fontsource lacks', async () => {
    expect(names(await pngLegendFontFiles(resolveLegendFontPreset('neutral'), 'Ⅻ'))).toEqual([['neutral', ['noto-sans-jp-latin', 'extra']]])
  })

  it.each(['starlight', 'electric'] as const)('%s: takes only the slices holding the characters drawn, and the slice with the space, as the other presets do', async id => {
    expect(names(await pngLegendFontFiles(resolveLegendFontPreset(id), 'Esc'))).toEqual([[id, ['latin']]])
    expect(names(await pngLegendFontFiles(resolveLegendFontPreset(id), 'かな'))).toEqual([[id, ['119', 'latin']]])
    const parts = await pngLegendFontFiles(resolveLegendFontPreset(id), 'Esc かな')
    const own = (await legendFontSliceSet(id))!.files
    // Each with the unicode-range it has on the page.
    for (const file of parts[0].files) expect(file).toEqual(own.find(item => item.url === file.url))
  })

  it('draws a character Electric leaves empty (♡) from Neutral, keeping Electric\'s file for the rest', async () => {
    const parts = await pngLegendFontFiles(resolveLegendFontPreset('electric'), '♡ Esc')
    expect(names(parts)).toEqual([['electric', ['latin']], ['neutral', ['noto-sans-jp-97']]])
    const electricRange = parseUnicodeRange(parts[0].files[0].unicodeRange)
    expect(rangesHave(electricRange, '♡'.codePointAt(0)!)).toBe(false)
    expect(rangesHave(parseUnicodeRange(parts[1].files[0].unicodeRange), '♡'.codePointAt(0)!)).toBe(true)
    // Only ♡: Electric's file still comes along for the space, which sets the baseline.
    expect(names(await pngLegendFontFiles(resolveLegendFontPreset('electric'), '♡'))).toEqual([
      ['electric', ['latin']], ['neutral', ['noto-sans-jp-97']]])
  })

  it.each([
    ['kawaii', '鷗', [['kawaii', ['latin']], ['neutral', ['noto-sans-jp-6']]]],
    ['gothic', '鷗', [['gothic', ['latin']], ['neutral', ['noto-sans-jp-6']]]],
    ['pixel', '鷗', [['pixel', ['latin']], ['neutral', ['noto-sans-jp-6']]]],
  ] as const)('%s: draws %s, an empty glyph of its own, from Neutral', async (id, text, expected) => {
    expect(names(await pngLegendFontFiles(resolveLegendFontPreset(id), text))).toEqual(expected)
  })

  it('gives Neutral\'s files only the characters the preset lacks, never one the preset draws', async () => {
    // Modern draws Ⅻ and Ω itself; Neutral's extra file also holds them, and adds 𰻞, which Modern lacks.
    const parts = await pngLegendFontFiles(resolveLegendFontPreset('modern'), 'ⅫΩ𰻞')
    const neutral = parts.find(part => part.preset.id === 'neutral')!
    expect(neutral.files.map(file => file.unicodeRange)).toEqual(['U+30ede'])
    const modern = parseUnicodeRange(parts[0].files.map(file => file.unicodeRange).join(','))
    for (const character of 'ⅫΩ') expect(rangesHave(modern, character.codePointAt(0)!), character).toBe(true)
  })

  it.each([
    ['electric', 'Esc かな ☆', [['electric', ['108', '119', 'latin']]]],
    ['starlight', 'Esc かな ♡', [['starlight', ['97', '119', 'latin']]]],
    ['kawaii', 'Esc かな ♡', [['kawaii', ['97', '119', 'latin']]]],
    ['pixel', 'Esc かな', [['pixel', ['119', 'latin']]]],
  ] as const)('%s: embeds only its own slices for a text with no empty glyph (%s)', async (id, text, expected) => {
    expect(names(await pngLegendFontFiles(resolveLegendFontPreset(id), text))).toEqual(expected)
  })

  it.each([
    ['electric', '♡', 'Legend 851 Gochikakutto', 400],
    ['kawaii', '鷗', 'Legend Nikumaru', 800],
  ] as const)('%s: writes Neutral\'s file for %s under the preset\'s own family and weight, so the image draws it', async (id, text, family, weight) => {
    const layout = fixture(text)
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      ({ ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode('wOF2font').buffer }) as Response)
    let style = ''
    await generatePngImage(layout, createInitialImageExportSettings(layout), resolveLegendFontPreset(id), 150, {
      generateSvg: async (_layout, _settings, _font, options) => { style = options?.embeddedStyle ?? ''; throw new Error('stop') },
    }).catch(() => undefined)
    const rules = style.split('\n')
    expect(rules).toHaveLength(2)
    for (const rule of rules) {
      expect(rule).toContain(`font-family:"${family}";src:url("data:font/woff2;base64,`)
      expect(rule).toContain(`font-weight:${weight};`)
    }
    expect(style).not.toContain('Legend Noto Sans JP')
    // The preset's own file holds the space; Neutral's holds the character the preset draws empty.
    const ranges = rules.map(rule => parseUnicodeRange(rule.match(/unicode-range:([^;]+);/)![1]))
    expect(rangesHave(ranges[0], 0x20)).toBe(true)
    expect(rangesHave(ranges[0], text.codePointAt(0)!)).toBe(false)
    expect(rangesHave(ranges[1], text.codePointAt(0)!)).toBe(true)
    fetchSpy.mockRestore()
  })

  it.each([true, false])('embeds the font of the layout name and the author, Neutral for what the preset lacks (key legends shown: %s)', async showLegends => {
    const layout = fixture(showLegends ? 'A' : '')
    layout.metadata.name = 'かな ♡'
    layout.metadata.author = 'kiyu'
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      ({ ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode('wOF2font').buffer }) as Response)
    let style = ''
    await generatePngImage(layout, { ...createInitialImageExportSettings(layout), showTitleInImage: true, showAuthorInImage: true, showLegends },
      resolveLegendFontPreset('electric'), 150, { generateSvg: async (_layout, _settings, _font, options) => { style = options?.embeddedStyle ?? ''; throw new Error('stop') } }).catch(() => undefined)
    const ranges = [...style.matchAll(/unicode-range:([^;]+);/g)].map(match => parseUnicodeRange(match[1]))
    // Every character of "Designed by kiyu" and of the name is in one of the files.
    for (const character of 'Designed by kiyuかな♡') expect(ranges.some(range => rangesHave(range, character.codePointAt(0)!)), character).toBe(true)
    expect(ranges).toHaveLength(3)
    fetchSpy.mockRestore()
  })

  it('checks the size limit for the image with its aspect ratio', () => {
    const layout = fixture()
    layout.keys[0].shape.primary.width = 30
    const settings = createInitialImageExportSettings(layout), neutral = resolveLegendFontPreset('neutral')
    expect(() => preflightPngImage(layout, settings, neutral, 300)).not.toThrow()
    expect(() => preflightPngImage(layout, { ...settings, aspectRatio: '1:1' }, neutral, 300))
      .toThrow(expect.objectContaining({ issues: [expect.objectContaining({ code: 'image.png_size_limit' })] }))
  })

  it('fetches and inlines just those files, each with its unicode-range', async () => {
    const layout = fixture('Esc')
    const fetched: string[] = []
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      fetched.push(String(input))
      return { ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode('wOF2font').buffer } as Response
    })
    let style = ''
    await generatePngImage(layout, createInitialImageExportSettings(layout), resolveLegendFontPreset('neutral'), 150, {
      generateSvg: async (_layout, _settings, _font, options) => { style = options?.embeddedStyle ?? ''; throw new Error('stop') },
    }).catch(() => undefined)
    expect(fetched).toHaveLength(1)
    expect(fetched[0]).toMatch(/noto-sans-jp-latin-400-normal/)
    expect(style.match(/@font-face/g)).toHaveLength(1)
    expect(style).toContain('font-family:"Legend Noto Sans JP";src:url("data:font/woff2;base64,')
    expect(style).toContain('font-display:block;unicode-range:U+')
    fetchSpy.mockRestore()
  })
})

