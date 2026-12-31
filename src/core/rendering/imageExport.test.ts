import { uToMm } from '../units/measurement'
import type { PngDpi } from './imageExport'
import { describe, expect, it } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../model/defaults'
import { DEFAULT_PNG_DPI, PNG_DPIS, pngPixelsPerMetre, pngPixelsPerU, authorTextForImage, computePngRasterBounds, finalizeImageBounds, formatImagePixels, IMAGE_AUTHOR_PREFIX,
  IMAGE_METADATA_TOKENS, imageSettingsIdentity, imageTextLines, imageViewBoxAttribute, measurementImageBounds,
  metadataTextForImage, pngDimensionsWithinProductLimit, prepareImageExport } from './imageExport'

const font = { fontFamily: '"Noto Sans JP", sans-serif', fontWeight: 400, fontStyle: 'normal' as const, ascentEm: 1.16, descentEm: .288 }
function fixture() {
  const layout = createDefaultLayout({ name: 'Image' })
  const key = createDefaultKey({ id: 'key-1', position: { x: -2, y: 1 }, primary: { width: 1, height: 2 },
    secondary: { offsetX: 1, offsetY: 1, width: 1.25, height: 1 } })
  key.legend.text.center = 'A  <b>日本語</b>\nB'
  layout.keys = [{ ...key, rotation: 90 }]
  return layout
}

describe('image export preparation', () => {
  it('uses Formal world bounds as a non-croppable base and does not mutate text', () => {
    const layout = fixture()
    const before = structuredClone(layout)
    const result = prepareImageExport(layout, { padding: .5, background: 'document', showGroups: true,
      showLegends: true, groupOpacity: .25, showTitleInImage: false, showAuthorInImage: false }, font)
    if (!('visual' in result)) throw new Error('unexpected error')
    expect(result.formalBounds).toEqual({ minX: -4, minY: 1, maxX: -2, maxY: 3.25 })
    expect(result.hasLegendText).toBe(true)
    expect(result.visual.keys[0].legends[0].lines.map(line => line.text)).toEqual(['A  <b>日本語</b>', 'B'])
    expect(layout).toEqual(before)
  })

  it('keeps Group theme and legends independently switchable', () => {
    const layout = fixture()
    layout.groups = [{ id: 'g', name: 'Group', color: '#FF0000' }]
    layout.keys[0].groupId = 'g'
    const shown = prepareImageExport(layout, { padding: 0, background: 'transparent', showGroups: true,
      showLegends: false, groupOpacity: 0, showTitleInImage: false, showAuthorInImage: false }, font)
    const hidden = prepareImageExport(layout, { padding: 0, background: 'transparent', showGroups: false,
      showLegends: true, groupOpacity: 1, showTitleInImage: false, showAuthorInImage: false }, font)
    if (!('visual' in shown) || !('visual' in hidden)) throw new Error('unexpected error')
    expect(shown.visual.groups).toHaveLength(1)
    expect(shown.visual.keys[0].legends).toEqual([])
    expect(shown.visual.keys[0].body.kind === 'standard' && shown.visual.keys[0].body.topColor.value).toBe('#FFFFFF')
    expect(hidden.visual.groups).toEqual([])
    expect(hidden.visual.keys[0].body.kind === 'standard' && hidden.visual.keys[0].body.topColor.value).toBe('#F5F3ED')
  })

  it('continues with Semantic Warnings but blocks Semantic Errors without using KLE export rules', () => {
    const warningLayout = fixture()
    warningLayout.keys[0].switchMount = undefined
    warningLayout.keys[0].legend.text.center = 'A\nB'
    const warning = prepareImageExport(warningLayout, { padding: .5, background: 'document', showGroups: true,
      showLegends: true, groupOpacity: .25, showTitleInImage: false, showAuthorInImage: false }, font)
    expect('visual' in warning).toBe(true)
    expect(warning.issues.map(issue => issue.code)).toContain('switch.missing')
    const errorLayout = fixture()
    errorLayout.keys = [{ ...errorLayout.keys[0], position: { x: Number.NaN, y: 0 } }]
    const error = prepareImageExport(errorLayout, { padding: .5, background: 'document', showGroups: true,
      showLegends: true, groupOpacity: .25, showTitleInImage: false, showAuthorInImage: false }, font)
    expect('visual' in error).toBe(false)
    expect(error.issues.map(issue => issue.code)).toContain('number.non_finite')
  })

  it('rejects empty/entity-only, invalid settings, semantic errors, and unsafe XML text', () => {
    const empty = createDefaultLayout({ name: 'Empty' })
    empty.groups = [{ id: 'g', name: 'Only entity', color: '#FFFFFF' }]
    expect(prepareImageExport(empty, { padding: .5, background: 'document', showGroups: true,
      showLegends: true, groupOpacity: .25, showTitleInImage: false, showAuthorInImage: false }, font).issues.map(issue => issue.code)).toContain('image.empty')
    const layout = fixture()
    layout.keys[0].legend.text.center = 'bad\u0001'
    const result = prepareImageExport(layout, { padding: Number.NaN, background: 'document', showGroups: true,
      showLegends: true, groupOpacity: 2, showTitleInImage: false, showAuthorInImage: false }, font)
    expect(result.issues.map(issue => issue.code)).toEqual(expect.arrayContaining([
      'image.invalid_padding', 'image.invalid_group_opacity', 'image.invalid_text_character']))
  })

  it('adds equal u padding and a common 128 px/u scale without rounding geometry', () => {
    expect(finalizeImageBounds({ minX: -.125, minY: 1.2, maxX: 2.375, maxY: 3.7 }, .5)).toEqual({
      artwork: { minX: -.125, minY: 1.2, maxX: 2.375, maxY: 3.7 },
      viewBox: { minX: -.625, minY: .7, maxX: 2.875, maxY: 4.2 }, width: 448, height: 448,
    })
    expect(finalizeImageBounds({ minX: 0, minY: 0, maxX: Number.MAX_VALUE, maxY: 1 }, .5)).toBeUndefined()
  })

  it('uses only effective image settings in identity', () => {
    expect(imageSettingsIdentity({ padding: .5, background: 'document', showGroups: true,
      showLegends: true, groupOpacity: .25, showTitleInImage: false, showAuthorInImage: false }))
      .toBe('0.5|document|1|1|0.25|0|0')
  })

  it('selects raw metadata only when enabled and non-whitespace without rewriting line endings', () => {
    const layout = fixture()
    layout.metadata.name = '  <title>\r\n日本語 \\n  '
    layout.metadata.author = '   '
    const settings = { padding: .5, background: 'document' as const, showGroups: true, showLegends: false,
      groupOpacity: .25, showTitleInImage: true, showAuthorInImage: true }
    const prepared = prepareImageExport(layout, settings, font)
    if (!('visual' in prepared)) throw new Error('unexpected error')
    expect(prepared.titleText).toBe(layout.metadata.name)
    expect(prepared.authorText).toBeUndefined()
    expect(prepared.hasMetadataText).toBe(true)
    expect(prepared.hasText).toBe(true)
    expect(imageTextLines(layout.metadata.name)).toEqual(['  <title>', '日本語 \\n  '])
    expect(metadataTextForImage('   ', true)).toBeUndefined()
    expect(metadataTextForImage(' value ', false)).toBeUndefined()
  })

  it('uses a 0.32u title and prefixes the raw multiline author exactly once for SVG and PNG preparation', () => {
    const layout = fixture()
    layout.metadata.author = '  Alice\r\nBob <author> \\n  '
    const before = structuredClone(layout.metadata)
    const prepared = prepareImageExport(layout, { padding: .5, background: 'document', showGroups: true,
      showLegends: false, groupOpacity: .25, showTitleInImage: true, showAuthorInImage: true }, font)
    if (!('visual' in prepared)) throw new Error('unexpected error')
    expect(IMAGE_METADATA_TOKENS.titleFontSize).toBe(.32)
    expect(IMAGE_METADATA_TOKENS.authorFontSize).toBe(.2)
    expect(prepared.authorText).toBe('Designed by   Alice\r\nBob <author> \\n  ')
    expect(imageTextLines(prepared.authorText!)).toEqual(['Designed by   Alice', 'Bob <author> \\n  '])
    expect(authorTextForImage('Ayano', true)).toBe('Designed by Ayano')
    expect(authorTextForImage('Alice\nBob', true)).toBe('Designed by Alice\nBob')
    expect(authorTextForImage(undefined, true)).toBeUndefined()
    expect(authorTextForImage('   ', true)).toBeUndefined()
    expect(authorTextForImage('Alice', false)).toBeUndefined()
    expect(IMAGE_AUTHOR_PREFIX).toBe('Designed by ')
    expect(layout.metadata).toEqual(before)
  })

  it('keeps metadata OFF/OFF byte inputs out of image identity dependencies and validates only displayed metadata', () => {
    const layout = fixture()
    layout.metadata.name = 'bad\u0001'
    const off = prepareImageExport(layout, { padding: .5, background: 'document', showGroups: true,
      showLegends: false, groupOpacity: .25, showTitleInImage: false, showAuthorInImage: false }, font)
    expect('visual' in off).toBe(true)
    const on = prepareImageExport(layout, { padding: .5, background: 'document', showGroups: true,
      showLegends: false, groupOpacity: .25, showTitleInImage: true, showAuthorInImage: false }, font)
    expect(on.issues).toContainEqual(expect.objectContaining({ code: 'image.invalid_text_character', path: 'metadata.name' }))
  })

  it('turns each dpi into px/u and into the whole pixels per metre a PNG states, 150 dpi first', () => {
    expect(PNG_DPIS.map(dpi => [dpi, pngPixelsPerU(dpi), pngPixelsPerMetre(dpi)])).toEqual([[72, 54, 2835], [150, 112.5, 5906], [300, 225, 11811]])
    for (const dpi of PNG_DPIS) expect(pngPixelsPerU(dpi)).toBeCloseTo(dpi * uToMm(1) / 25.4, 10)
    expect(DEFAULT_PNG_DPI).toBe(150)
  })

  it.each(PNG_DPIS)('computes outward integer PNG bounds at %s dpi without separate axis scaling', dpi => {
    const pixelsPerU = pngPixelsPerU(dpi)
    const artwork = { minX: -1.125, minY: .2, maxX: 1.208, maxY: 2.701 }
    const result = computePngRasterBounds(artwork, .05, dpi)!
    const exactWidth = (artwork.maxX - artwork.minX + .1) * pixelsPerU
    const exactHeight = (artwork.maxY - artwork.minY + .1) * pixelsPerU
    expect(result.width).toBe(Math.ceil(exactWidth))
    expect(result.height).toBe(Math.ceil(exactHeight))
    // The edges are the exact decimals, not the float sums such as 0.15000000000000002.
    expect(result.viewBox.minX).toBe(-1.175)
    expect(result.viewBox.minY).toBe(.15)
    expect((result.viewBox.maxX - result.viewBox.minX) * pixelsPerU).toBeCloseTo(result.width, 10)
    expect((result.viewBox.maxY - result.viewBox.minY) * pixelsPerU).toBeCloseTo(result.height, 10)
    expect(result.viewBox.maxX).toBeGreaterThanOrEqual(artwork.maxX + .05)
    expect(result.viewBox.maxY).toBeGreaterThanOrEqual(artwork.maxY + .05)
  })

  it('enforces both inclusive PNG product limits without applying them to SVG bounds', () => {
    expect(pngDimensionsWithinProductLimit(8192, 1953)).toBe(true)
    expect(pngDimensionsWithinProductLimit(4000, 4000)).toBe(true)
    expect(pngDimensionsWithinProductLimit(4096, 4096)).toBe(false)
    expect(pngDimensionsWithinProductLimit(8192, 1954)).toBe(false)
    expect(pngDimensionsWithinProductLimit(8193, 1)).toBe(false)
    expect(pngDimensionsWithinProductLimit(Number.MAX_SAFE_INTEGER, 2)).toBe(false)
    expect(computePngRasterBounds({ minX: 0, minY: 0, maxX: 40, maxY: 40 }, 0, 150)).toMatchObject({ width: 4500, height: 4500 })
    expect(finalizeImageBounds({ minX: 0, minY: 0, maxX: 40, maxY: 40 }, 0)).toMatchObject({ width: 5120, height: 5120 })
    expect(computePngRasterBounds({ minX: 0, minY: 0, maxX: 1, maxY: 1 }, 0, 96 as PngDpi)).toBeUndefined()
  })

  it('takes a full-size keyboard at 300 dpi', () => {
    const { width, height } = computePngRasterBounds({ minX: 0, minY: 0, maxX: 22.5, maxY: 6.5 }, .5, 300)!
    expect([width, height]).toEqual([5288, 1688])
    expect(pngDimensionsWithinProductLimit(width, height)).toBe(true)
  })
})

/** What getBBox gives back: a single-precision float. */
const f32 = (value: number) => Math.fround(value)

describe('image size without float noise', () => {
  // A 3.25 × 1.83 u key area measured in single precision, the kind of input that showed 536.0000038 px.
  const measured = { minX: f32(-.0000001), minY: f32(.0000002), maxX: f32(3.2500000298), maxY: f32(1.8300000131) }

  it('gives exact SVG sizes when the measured edges carry float noise', () => {
    const bounds = finalizeImageBounds(measured, .5)!
    expect(bounds.width).toBe(544)
    expect(bounds.height).toBe(362.24)
    expect(bounds.viewBox).toEqual({ minX: -.5, minY: -.5, maxX: 3.75, maxY: 2.33 })
    expect(imageViewBoxAttribute(bounds.viewBox)).toBe('-0.5 -0.5 4.25 2.83')
  })

  it.each([[72, 216], [150, 450], [300, 900]] as const)('gives an exact 4 u image a %s dpi PNG of %s px, not one more', (dpi, pixels) => {
    const fourU = { minX: f32(.5 - 1e-7), minY: f32(.5 - 1e-7), maxX: f32(3.5 + 1e-7), maxY: f32(3.5 + 1e-7) }
    expect(computePngRasterBounds(fourU, .5, dpi)).toMatchObject({ width: pixels, height: pixels })
    expect(finalizeImageBounds(fourU, .5)).toMatchObject({ width: 512, height: 512 })
  })

  it('moves a real overflow outward to the 1/10000 u grid so nothing painted is cut', () => {
    const bounds = finalizeImageBounds({ minX: -.00043, minY: 0, maxX: 1.23456, maxY: 1 }, .3)!
    expect(bounds.viewBox).toEqual({ minX: -.3005, minY: -.3, maxX: 1.5346, maxY: 1.3 })
    expect(bounds.width).toBe(234.8928)
    expect(bounds.height).toBe(204.8)
    expect(computePngRasterBounds({ minX: -.00043, minY: 0, maxX: 1.23456, maxY: 1 }, .3, 72)).toMatchObject({ width: 100, height: 87 })
  })

  it('keeps exact drawn edges such as half a group stroke where they are', () => {
    // The default layout: keys 7.6 × 4.3 u and a group frame 0.1 u out with a 0.015 u stroke.
    const measured = { minX: f32(-.1075), minY: 0, maxX: f32(7.7075), maxY: f32(4.4075) }
    const bounds = finalizeImageBounds(measured, .5)!
    expect(bounds.viewBox).toEqual({ minX: -.6075, minY: -.5, maxX: 8.2075, maxY: 4.9075 })
    expect([bounds.width, bounds.height]).toEqual([1128.32, 692.16])
    // 8.815 × 5.4075 u at 54, 112.5 and 225 px/u.
    expect(PNG_DPIS.map(dpi => { const png = computePngRasterBounds(measured, .5, dpi)!; return [png.width, png.height] }))
      .toEqual([[477, 293], [992, 609], [1984, 1217]])
  })

  it('keeps typed padding exact on the grid', () => {
    for (const padding of [0, .1, .25, .3, .5, 1.7]) {
      const bounds = finalizeImageBounds({ minX: 0, minY: 0, maxX: 4.25, maxY: 1 }, padding)!
      expect(bounds.viewBox.minX).toBe(0 - padding)
      expect(bounds.viewBox.maxX).toBe(Number((4.25 + padding).toFixed(3)))
      expect(String(bounds.width)).toMatch(/^\d+(\.\d{1,4})?$/)
    }
  })

  it('shows sizes with at most two decimals and no trailing zeros', () => {
    expect(formatImagePixels(536.0000038146973)).toBe('536')
    expect(formatImagePixels(298.2400016784668)).toBe('298.24')
    expect(formatImagePixels(234.8928)).toBe('234.89')
    expect(formatImagePixels(204.8)).toBe('204.8')
    expect(formatImagePixels(512)).toBe('512')
  })

  it('lays out the measurement SVG at the export scale of 128 px/u', () => {
    expect(measurementImageBounds({ minX: -2, minY: 1, maxX: 2.25, maxY: 4 })).toEqual({ viewBox: '-2 1 4.25 3', width: 544, height: 384 })
  })
})
