import { describe, expect, it } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../model/defaults'
import { authorTextForImage, computePngRasterBounds, finalizeImageBounds, IMAGE_AUTHOR_PREFIX,
  IMAGE_METADATA_TOKENS, imageSettingsIdentity, imageTextLines, metadataTextForImage,
  measurementImageBounds, pngDimensionsWithinProductLimit, prepareImageExport } from './imageExport'

const font = { fontFamily: '"Noto Sans JP", sans-serif', fontWeight: 400, fontStyle: 'normal' as const }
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
    expect(IMAGE_METADATA_TOKENS.authorFontSize).toBe(.16)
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

  it.each([64, 128, 256])('computes outward integer PNG bounds at %s px/u without separate axis scaling', resolution => {
    const artwork = { minX: -1.125, minY: .2, maxX: 1.208, maxY: 2.701 }
    const result = computePngRasterBounds(artwork, .05, resolution)!
    const exactWidth = (artwork.maxX - artwork.minX + .1) * resolution
    const exactHeight = (artwork.maxY - artwork.minY + .1) * resolution
    expect(result.width).toBe(Math.ceil(exactWidth))
    expect(result.height).toBe(Math.ceil(exactHeight))
    expect(result.viewBox.minX).toBe(artwork.minX - .05)
    expect(result.viewBox.minY).toBe(artwork.minY - .05)
    expect((result.viewBox.maxX - result.viewBox.minX) * resolution).toBeCloseTo(result.width, 10)
    expect((result.viewBox.maxY - result.viewBox.minY) * resolution).toBeCloseTo(result.height, 10)
    expect(result.viewBox.maxX).toBeGreaterThanOrEqual(artwork.maxX + .05)
    expect(result.viewBox.maxY).toBeGreaterThanOrEqual(artwork.maxY + .05)
  })

  it('enforces both inclusive PNG product limits without applying them to SVG bounds', () => {
    expect(pngDimensionsWithinProductLimit(4096, 3906)).toBe(true)
    expect(pngDimensionsWithinProductLimit(4000, 4000)).toBe(true)
    expect(pngDimensionsWithinProductLimit(4096, 4096)).toBe(false)
    expect(pngDimensionsWithinProductLimit(4097, 1)).toBe(false)
    expect(pngDimensionsWithinProductLimit(Number.MAX_SAFE_INTEGER, 2)).toBe(false)
    expect(computePngRasterBounds({ minX: 0, minY: 0, maxX: 40, maxY: 40 }, 0, 128)).toMatchObject({ width: 5120, height: 5120 })
    expect(finalizeImageBounds({ minX: 0, minY: 0, maxX: 40, maxY: 40 }, 0)).toMatchObject({ width: 5120, height: 5120 })
    expect(computePngRasterBounds({ minX: 0, minY: 0, maxX: 1, maxY: 1 }, 0, 96)).toBeUndefined()
  })

  it('lays out the measurement SVG at the export scale of 128 px/u', () => {
    expect(measurementImageBounds({ minX: -2, minY: 1, maxX: 2.25, maxY: 4 })).toEqual({ viewBox: '-2 1 4.25 3', width: 544, height: 384 })
  })
})
