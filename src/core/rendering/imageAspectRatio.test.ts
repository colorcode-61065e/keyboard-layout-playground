import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { createDefaultGroup, createDefaultKey, createDefaultLayout } from '../model/defaults'
import { computePngRasterBounds, contentBoundsForCorners, createInitialImageExportSettings, finalizeImageBounds, IMAGE_METADATA_TOKENS,
  imageSettingsIdentity, imageUsesLegendFont, metadataTextColor, PNG_DPIS, pngPixelsPerU } from './imageExport'
import { contrastRatio } from './color'

const RATIOS = [['1:1', 1, 1], ['4:3', 4, 3], ['16:9', 16, 9]] as const
const onGrid = (value: number) => Math.abs(value * 10000 - Math.round(value * 10000)) < 1e-6
const artworks = fc.record({ x: fc.double({ min: -20, max: 20, noNaN: true }), y: fc.double({ min: -20, max: 20, noNaN: true }),
  width: fc.double({ min: .5, max: 30, noNaN: true }), height: fc.double({ min: .5, max: 30, noNaN: true }), padding: fc.constantFrom(0, .05, .5, 1.7) })

describe('image aspect ratio', () => {
  it.each(RATIOS)('%s: the SVG has exactly the ratio, its edges are on the grid and the artwork is centred', (ratio, w, h) => {
    fc.assert(fc.property(artworks, ({ x, y, width, height, padding }) => {
      const artwork = { minX: x, minY: y, maxX: x + width, maxY: y + height }
      const plain = finalizeImageBounds(artwork, padding)!, { viewBox, ...image } = finalizeImageBounds(artwork, padding, 128, ratio)!
      expect(image.width * h).toBeCloseTo(image.height * w, 6)
      for (const edge of Object.values(viewBox)) expect(onGrid(edge)).toBe(true)
      const added = { left: plain.viewBox.minX - viewBox.minX, right: viewBox.maxX - plain.viewBox.maxX,
        top: plain.viewBox.minY - viewBox.minY, bottom: viewBox.maxY - plain.viewBox.maxY }
      for (const side of Object.values(added)) expect(side).toBeGreaterThan(-1e-9)
      expect(Math.abs(added.left - added.right)).toBeLessThan(1.01e-4)
      expect(Math.abs(added.top - added.bottom)).toBeLessThan(1.01e-4)
      // Only the direction that is short grows, but for the few steps that make the ratio exact.
      expect(Math.min(added.left + added.right, added.top + added.bottom)).toBeLessThan(17e-4)
    }))
  })

  it.each(RATIOS)('%s: the PNG has exactly the ratio in whole pixels, at the px/u of its dpi, and covers the artwork', (ratio, w, h) => {
    fc.assert(fc.property(artworks, fc.constantFrom(...PNG_DPIS), ({ x, y, width, height, padding }, dpi) => {
      const artwork = { minX: x, minY: y, maxX: x + width, maxY: y + height }
      const plain = finalizeImageBounds(artwork, padding)!.viewBox, { viewBox, ...image } = computePngRasterBounds(artwork, padding, dpi, ratio)!
      expect([Number.isInteger(image.width), image.width * h]).toEqual([true, image.height * w])
      expect((viewBox.maxX - viewBox.minX) * pngPixelsPerU(dpi)).toBeCloseTo(image.width, 6)
      expect((viewBox.maxY - viewBox.minY) * pngPixelsPerU(dpi)).toBeCloseTo(image.height, 6)
      expect(onGrid(viewBox.minX) && onGrid(viewBox.minY)).toBe(true)
      expect(Math.min(plain.minX - viewBox.minX, plain.minY - viewBox.minY, viewBox.maxX - plain.maxX, viewBox.maxY - plain.maxY)).toBeGreaterThan(-1e-9)
    }))
  })

  it('leaves the bounds of "auto" as they are without the argument', () => {
    const artwork = { minX: -.1075, minY: 0, maxX: 7.7075, maxY: 4.4075 }
    expect(finalizeImageBounds(artwork, .5, 128, 'auto')).toEqual(finalizeImageBounds(artwork, .5))
    for (const dpi of PNG_DPIS) expect(computePngRasterBounds(artwork, .5, dpi, 'auto')).toEqual(computePngRasterBounds(artwork, .5, dpi))
  })

  it('is part of the settings identity, so that an image of another ratio is not kept', () => {
    const settings = createInitialImageExportSettings(createDefaultLayout({ name: '' }))
    expect(settings.aspectRatio).toBe('auto')
    const identities = [undefined, ...RATIOS.map(([ratio]) => ratio)].map(aspectRatio => imageSettingsIdentity({ ...settings, aspectRatio }))
    expect(new Set(identities).size).toBe(4)
    expect(imageSettingsIdentity(settings)).toBe(identities[0])
  })
})

describe('the layout name and the author in the corners', () => {
  const block = fc.record({ width: fc.double({ min: .1, max: 30, noNaN: true }), height: fc.double({ min: .1, max: 4, noNaN: true }) })

  it('keeps them clear of the artwork and of each other for every ratio', () => {
    fc.assert(fc.property(artworks, fc.constantFrom(...RATIOS), fc.option(block, { nil: undefined }), fc.option(block, { nil: undefined }), (a, [ratio], title, author) => {
      const artwork = { minX: a.x, minY: a.y, maxX: a.x + a.width, maxY: a.y + a.height }
      const { viewBox: box } = finalizeImageBounds(contentBoundsForCorners(artwork, a.padding, ratio, title, author), a.padding, 128, ratio)!
      const texts = [
        title && { minX: box.minX + a.padding, minY: box.minY + a.padding, maxX: box.minX + a.padding + title.width, maxY: box.minY + a.padding + title.height },
        author && { minX: box.maxX - a.padding - author.width, minY: box.maxY - a.padding - author.height, maxX: box.maxX - a.padding, maxY: box.maxY - a.padding },
      ].filter(item => item !== undefined)
      const apart = (p: typeof artwork, q: typeof artwork) => Math.max(q.minX - p.maxX, p.minX - q.maxX, q.minY - p.maxY, p.minY - q.maxY)
      for (const text of texts) {
        expect(apart(text, artwork)).toBeGreaterThan(IMAGE_METADATA_TOKENS.artworkGap - 1e-3)
        expect(Math.min(text.minX - box.minX, box.maxX - text.maxX)).toBeGreaterThan(a.padding - 1e-3)
      }
      if (texts.length === 2) expect(apart(texts[0], texts[1])).toBeGreaterThan(IMAGE_METADATA_TOKENS.artworkGap - 1e-3)
    }), { numRuns: 500 })
  })

  it('does not enlarge the image when the ratio leaves room for them', () => {
    const artwork = { minX: 0, minY: 0, maxX: 15, maxY: 5 }
    expect(contentBoundsForCorners(artwork, .5, '1:1', { width: 3, height: .4 }, { width: 2, height: .2 })).toMatchObject({ minX: 0, maxX: 15 })
  })
})

describe('the colour of the layout name and the author', () => {
  const settings = createInitialImageExportSettings(createDefaultLayout({ name: '' }))
  it('is dark on light, light on dark, and the usual grey on transparent', () => {
    expect(['#E9E9E9', '#FFFFFF', '#222222', '#000000'].map(color => metadataTextColor(settings, color))).toEqual(['#333333', '#333333', '#F2F2F2', '#F2F2F2'])
    expect(metadataTextColor({ ...settings, background: 'transparent' }, '#000000')).toBe('#333333')
  })
  it('can be read on any background', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 0xffffff }), value => {
      const color = '#' + value.toString(16).padStart(6, '0')
      expect(contrastRatio(metadataTextColor(settings, color), color)).toBeGreaterThanOrEqual(4.5)
    }))
  })
})

it('needs the Legend Font for a layout name or an author alone, not for blank ones', () => {
  const layout = createDefaultLayout({ name: ' \n ' })
  layout.keys = [createDefaultKey({ id: 'k', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })]
  const settings = { ...createInitialImageExportSettings(layout), showTitleInImage: true, showAuthorInImage: true }
  expect(imageUsesLegendFont(layout, settings)).toBe(false)
  layout.metadata.author = 'kiyu'
  expect(imageUsesLegendFont(layout, settings)).toBe(true)
  expect(imageUsesLegendFont(layout, { ...settings, showAuthorInImage: false })).toBe(false)
})

it('needs the Legend Font for the name of a group that is drawn', () => {
  const layout = createDefaultLayout({ name: '' })
  layout.keys = [createDefaultKey({ id: 'k', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })]
  layout.groups = [createDefaultGroup('g', 'Fn')]
  const settings = { ...createInitialImageExportSettings(layout), showGroups: true, showLegends: false }
  // Without a key the group is not drawn.
  expect(imageUsesLegendFont(layout, settings)).toBe(false)
  layout.keys[0].groupId = 'g'
  expect(imageUsesLegendFont(layout, settings)).toBe(true)
  expect(imageUsesLegendFont(layout, { ...settings, showGroups: false })).toBe(false)
  layout.groups[0].name = ''
  expect(imageUsesLegendFont(layout, settings)).toBe(false)
})
