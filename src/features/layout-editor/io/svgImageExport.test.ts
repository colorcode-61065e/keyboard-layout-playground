// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { createInitialImageExportSettings } from '../../../core/rendering/imageExport'
import type { ImageExportSettings } from '../../../core/rendering/imageExport'
import { legendFontExternalRenderSpec, resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'
import { generateSvgImage } from './svgImageExport'

/**
 * jsdom has no SVG geometry, so these tests stand in for the browser's getBBox and getCTM.
 * Every element measures as the unit box of the one key, except the element a test picks,
 * which gets the box under test. The point is how the measurement treats that box.
 */
const MARK = 'MARK'
const UNIT = { x: 0, y: 0, width: 1, height: 1 }

interface Box { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
type Picker = (element: Element) => Box | undefined

class IdentityMatrix {
  readonly a = 1; readonly b = 0; readonly c = 0; readonly d = 1; readonly e = 0; readonly f = 0
  inverse() { return this }
  multiply() { return this }
}

class TestPoint {
  readonly x: number
  readonly y: number
  constructor(x = 0, y = 0) { this.x = x; this.y = y }
  matrixTransform(m: IdentityMatrix) { return new TestPoint(m.a * this.x + m.c * this.y + m.e, m.b * this.x + m.d * this.y + m.f) }
}

let pick: Picker = () => undefined

function layoutWithLegend(text: string) {
  const layout = createDefaultLayout({ name: 'Measure' })
  const key = createDefaultKey({ id: 'key', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
  key.legend.text.center = text
  layout.keys = [key]
  return layout
}

function exportWith(text: string, picker: Picker) {
  pick = picker
  const layout = layoutWithLegend(text)
  return generateSvgImage(layout, createInitialImageExportSettings(layout), legendFontExternalRenderSpec(resolveLegendFontPreset('neutral')))
}

/** The legend's own text and tspan, which carry the legend characters. */
const legendText = (box: Box): Picker => element =>
  (element.tagName === 'text' || element.tagName === 'tspan') && element.textContent === MARK ? box : undefined

function isStroked(element: Element) {
  const stroke = element.getAttribute('stroke')
  return stroke !== null && stroke !== 'none' && Number(element.getAttribute('stroke-opacity') ?? 1) !== 0
}

describe('image export measurement', () => {
  beforeEach(() => {
    vi.stubGlobal('DOMPoint', TestPoint)
    const proto = window.SVGElement.prototype as unknown as Record<string, unknown>
    proto.getBBox = function getBBox(this: Element) { return pick(this) ?? UNIT }
    proto.getCTM = () => new IdentityMatrix()
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:measure')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    ;(window.HTMLImageElement.prototype as unknown as Record<string, unknown>).decode = async () => {}
  })

  afterEach(() => {
    const proto = window.SVGElement.prototype as unknown as Record<string, unknown>
    delete proto.getBBox
    delete proto.getCTM
    delete proto.getComputedTextLength
    delete (window.HTMLImageElement.prototype as unknown as Record<string, unknown>).decode
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    pick = () => undefined
  })

  /** The bounds when every element, the legend included, measures as the key's unit box. */
  const plainBounds = async () => (await exportWith(MARK, () => undefined)).bounds.artwork

  it('measures the plain key, stroked outlines included, when every element has an area', async () => {
    const bounds = await plainBounds()
    expect(bounds.minX).toBeLessThan(0)
    expect(bounds.maxX).toBeGreaterThan(1)
  })

  it('skips unstroked text with a positive width and no height, such as a legend of only spaces', async () => {
    const result = await exportWith(MARK, legendText({ x: 5, y: 5, width: 0.3, height: 0 }))
    expect(result.bounds.artwork).toEqual(await plainBounds())
  })

  it('skips unstroked text with no width and a positive height', async () => {
    const result = await exportWith(MARK, legendText({ x: 5, y: 5, width: 0, height: 0.3 }))
    expect(result.bounds.artwork).toEqual(await plainBounds())
  })

  it('still skips an unstroked element with no width and no height', async () => {
    const result = await exportWith(MARK, legendText({ x: 5, y: 5, width: 0, height: 0 }))
    expect(result.bounds.artwork).toEqual(await plainBounds())
  })

  it('keeps a stroked element with no height inside the bounds, stroke included', async () => {
    let strokeWidth = Number.NaN
    let target: Element | undefined
    const result = await exportWith(MARK, element => {
      if (target === undefined && element.tagName === 'path' && isStroked(element)) {
        target = element
        strokeWidth = Number(element.getAttribute('stroke-width') ?? 1)
      }
      return element === target ? { x: 0, y: 3, width: 1, height: 0 } : undefined
    })
    expect(target).toBeDefined()
    expect(strokeWidth).toBeGreaterThan(0)
    expect(result.bounds.artwork.maxY).toBeCloseTo(3 + strokeWidth / 2)
  })

  it('keeps a stroked element with no width inside the bounds, stroke included', async () => {
    let strokeWidth = Number.NaN
    let target: Element | undefined
    const result = await exportWith(MARK, element => {
      if (target === undefined && element.tagName === 'path' && isStroked(element)) {
        target = element
        strokeWidth = Number(element.getAttribute('stroke-width') ?? 1)
      }
      return element === target ? { x: 4, y: 0, width: 0, height: 1 } : undefined
    })
    expect(target).toBeDefined()
    expect(result.bounds.artwork.maxX).toBeCloseTo(4 + strokeWidth / 2)
  })

  it.each([
    ['a NaN value', { x: 0, y: 0, width: Number.NaN, height: 1 }],
    ['an infinite value', { x: 0, y: Number.POSITIVE_INFINITY, width: 1, height: 1 }],
    ['a negative width', { x: 0, y: 0, width: -1, height: 1 }],
    ['a negative height', { x: 0, y: 0, width: 1, height: -0.5 }],
  ])('still fails with image.measurement_failed for %s', async (_name, box) => {
    await expect(exportWith(MARK, legendText(box))).rejects.toMatchObject({
      issues: [expect.objectContaining({ code: 'image.measurement_failed' })],
    })
  })

  /** The svg each measured element sat in, as its attributes were while it was measured. */
  function measuringRoots(picker: Picker = () => undefined) {
    const roots: { tag: string; role: string | null; viewBox: string | null; width: string | null; height: string | null;
      styleWidth: string; styleHeight: string }[] = []
    return { roots, picker: (element: Element) => {
      const svg = element.closest('svg')!
      roots.push({ tag: element.tagName, role: element.getAttribute('data-export-metadata'), viewBox: svg.getAttribute('viewBox'),
        width: svg.getAttribute('width'), height: svg.getAttribute('height'),
        styleWidth: (svg as unknown as HTMLElement).style.width, styleHeight: (svg as unknown as HTMLElement).style.height })
      return picker(element)
    } }
  }

  it('measures in an svg laid out at the export scale of 128 px/u, not at 1 px/u', async () => {
    const { roots, picker } = measuringRoots()
    const layout = layoutWithLegend(MARK)
    const key = createDefaultKey({ id: 'wide', position: { x: 0, y: 0 }, primary: { width: 2.25, height: 1 } })
    key.legend.text.center = MARK
    layout.keys = [key]
    pick = picker
    await generateSvgImage(layout, createInitialImageExportSettings(layout), legendFontExternalRenderSpec(resolveLegendFontPreset('neutral')))
    expect(roots.length).toBeGreaterThan(0)
    for (const root of roots) {
      expect(root).toMatchObject({ viewBox: '0 0 2.25 1', width: '288', height: '128', styleWidth: '288px', styleHeight: '128px' })
    }
  })

  it('measures the title and author in the same 128 px/u svg', async () => {
    const { roots, picker } = measuringRoots()
    const layout = layoutWithLegend(MARK)
    layout.metadata.name = 'Title'
    layout.metadata.author = 'Me'
    ;(window.SVGElement.prototype as unknown as Record<string, unknown>).getComputedTextLength = () => 1
    pick = picker
    try {
      await generateSvgImage(layout, { ...createInitialImageExportSettings(layout), showTitleInImage: true, showAuthorInImage: true },
        legendFontExternalRenderSpec(resolveLegendFontPreset('neutral')))
    } finally {
      delete (window.SVGElement.prototype as unknown as Record<string, unknown>).getComputedTextLength
    }
    const metadata = roots.filter(root => root.role !== null)
    expect(metadata.map(root => root.role).sort()).toEqual(['author', 'title'])
    for (const root of metadata) expect(root).toMatchObject({ viewBox: '0 0 1 1', width: '128', height: '128' })
  })

  /** Texts measure as the unit box, as every element does here. */
  async function withNames(settings: Partial<ImageExportSettings>, background?: string) {
    const layout = layoutWithLegend(MARK)
    layout.metadata.name = 'Title'
    layout.metadata.author = 'Me'
    if (background) layout.appearance.backgroundColor = background
    const proto = window.SVGElement.prototype as unknown as Record<string, unknown>
    proto.getComputedTextLength = () => 1
    // The author is anchored at its end.
    pick = element => element.getAttribute('data-export-metadata') === 'author' ? { x: -1, y: -.3, width: 1, height: 1 } : undefined
    try {
      const result = await generateSvgImage(layout, { ...createInitialImageExportSettings(layout), showTitleInImage: true, showAuthorInImage: true, ...settings },
        legendFontExternalRenderSpec(resolveLegendFontPreset('kawaii')))
      const svg = new DOMParser().parseFromString(result.svgText, 'text/html')
      const [title, author] = ['title', 'author'].map(role => {
        const text = svg.querySelector(`[data-export-metadata="${role}"]`)!
        const [x, y] = /translate\(([^ ]+) ([^)]+)\)/.exec(text.parentElement!.getAttribute('transform')!)!.slice(1).map(Number)
        return { text, x, y }
      })
      return { ...result.bounds, title, author }
    } finally { delete proto.getComputedTextLength }
  }

  it('writes the layout name and the author in the Legend Font, in a colour for the background', async () => {
    for (const [background, color] of [['#FFFFFF', '#333333'], ['#222222', '#F2F2F2']]) {
      const { title, author } = await withNames({}, background)
      for (const { text } of [title, author]) {
        expect([text.getAttribute('font-family'), text.getAttribute('font-weight'), text.getAttribute('fill')])
          .toEqual(['"にくまるフォント", "Noto Sans JP", sans-serif', '800', color])
      }
    }
  })

  it('lines them up with the ends of the artwork, or puts them into the corners of an image with a ratio', async () => {
    const artwork = await plainBounds()
    const auto = await withNames({})
    expect(auto.title.x).toBeCloseTo(artwork.minX)
    expect(auto.author.x).toBeCloseTo(artwork.maxX)
    const wide = await withNames({ aspectRatio: '16:9', padding: .25 })
    expect(wide.title.x).toBeCloseTo(wide.viewBox.minX + .25)
    expect(wide.title.y).toBeCloseTo(wide.viewBox.minY + .25)
    expect(wide.author.x).toBeCloseTo(wide.viewBox.maxX - .25)
    expect(wide.author.y + .2 * 1.28).toBeCloseTo(wide.viewBox.maxY - .25)
  })

  it('draws the case under everything else and counts it as artwork, with the padding outside it', async () => {
    pick = () => undefined
    const layout = layoutWithLegend(MARK)
    const font = legendFontExternalRenderSpec(resolveLegendFontPreset('neutral'))
    const settings = createInitialImageExportSettings(layout)
    const plain = await generateSvgImage(layout, settings, font)
    const framed = await generateSvgImage(layout, { ...settings, case: { show: true, range: 'auto', tagIds: [] } }, font)
    expect(plain.svgText).not.toContain('data-layer="cases"')
    expect(framed.svgText.indexOf('data-layer="cases"')).toBeGreaterThan(0)
    expect(framed.svgText.indexOf('data-layer="cases"')).toBeLessThan(framed.svgText.indexOf('data-layer="bodies"'))
    // One key is measured as the unit box; the case is 0.3 u wider on every side whatever a browser would measure for it.
    expect(framed.bounds.viewBox).toEqual({ minX: -.8, minY: -.8, maxX: 1.8, maxY: 1.8 })
    expect(framed.svgText).not.toMatch(/<(filter|pattern|image|script|foreignObject)/)
    const again = await generateSvgImage(layout, { ...settings, case: { show: true, range: 'auto', tagIds: [] } }, font)
    expect(again.svgText).toBe(framed.svgText)
  })

  it('draws a desk from its own numbers, in its order and without filters, patterns or images', async () => {
    pick = () => undefined
    ;(window.SVGElement.prototype as unknown as Record<string, unknown>).getComputedTextLength = () => 1
    const layout = layoutWithLegend(MARK)
    layout.metadata.name = 'Name'
    layout.metadata.author = 'Author'
    const font = legendFontExternalRenderSpec(resolveLegendFontPreset('neutral'))
    const settings: ImageExportSettings = { ...createInitialImageExportSettings(layout), padding: 7, background: 'transparent', showTitleInImage: true, showAuthorInImage: true,
      case: { show: true, range: 'auto', tagIds: [] }, desk: { show: true, color: 'wood', mat: '600x300', mouse: true, aspectRatio: '16:9' } }
    const result = await generateSvgImage(layout, settings, font)
    const places = ['data-desk="wood"', 'data-desk-shadow="name"', 'data-export-metadata="title"', 'data-export-metadata="author"', 'data-desk-shadow="mat"', 'data-desk-mat',
      'data-desk-stitching', 'data-desk-shadow="keyboard"', 'data-layer="cases"', 'data-layer="case-light"', 'data-layer="bodies"', 'data-layer="legends"', 'data-desk-shadow="mouse"'].map(mark => result.svgText.indexOf(mark))
    expect(places.every(place => place > 0)).toBe(true)
    expect(places).toEqual(places.toSorted((a, b) => a - b))
    expect(result.svgText).not.toMatch(/<(filter|pattern|image|script|foreignObject)/)
    expect(result.svgText).not.toContain('data-export-background')
    expect((await generateSvgImage(layout, settings, font)).svgText).toBe(result.svgText)
    // Measured far larger than it is, a legend moves the edges of a plain image only.
    pick = legendText({ x: -50, y: -50, width: 100, height: 100 })
    expect((await generateSvgImage(layout, settings, font)).bounds.viewBox).toEqual(result.bounds.viewBox)
    pick = () => undefined
    expect(await generateSvgImage(layout, { ...settings, desk: { ...settings.desk!, mat: '800x400' } }, font, { pngWidth: 2560 }))
      .toMatchObject({ bounds: { width: 2560, height: 1440 } })
  })

  it('writes the final svg size and viewBox without float noise', async () => {
    const result = await exportWith(MARK, legendText({ x: Math.fround(.1), y: Math.fround(.2), width: Math.fround(.8), height: Math.fround(1.2300001) }))
    const root = /<svg[^>]*>/.exec(result.svgText)![0]
    expect(root).toMatch(/ width="\d+(\.\d{1,4})?"/)
    expect(root).toMatch(/ height="\d+(\.\d{1,4})?"/)
    expect(/viewBox="([^"]+)"/.exec(root)![1].split(' ').every(value => /^-?\d+(\.\d{1,4})?$/.test(value))).toBe(true)
  })
})
