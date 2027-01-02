// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout, createDefaultTrackball } from '../../../core/model/defaults'
import { DESK_SHADOWS, shadowReach } from '../../../core/rendering/deskScene'
import { createInitialImageExportSettings, INITIAL_IMAGE_DESK } from '../../../core/rendering/imageExport'
import type { ImageDeskSettings, ImageExportSettings } from '../../../core/rendering/imageExport'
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

  it('draws a ball with all of its grain, whatever the zoom of the canvas', async () => {
    pick = () => undefined
    const layout = layoutWithLegend(MARK)
    layout.parts = [createDefaultTrackball({ id: 'ball', position: { x: 2, y: 0 } })]
    const { blob } = await generateSvgImage(layout, createInitialImageExportSettings(layout), legendFontExternalRenderSpec(resolveLegendFontPreset('neutral')))
    const svg = await blob.text()
    expect(svg.match(/<feTurbulence/g)).toHaveLength(2)
    expect(svg).not.toContain('data-part-smooth')
  })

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

  it('counts a group name past the sides of its frame, but not the box of its font above and below the frame', async () => {
    const layout = layoutWithLegend(MARK)
    layout.groups.push({ id: 'g', name: 'Group', color: '#C9B5DD' })
    layout.keys[0].groupId = 'g'
    const boundsWith = async (box: Box) => {
      pick = element => element.matches('[data-group-name]') ? box : undefined
      return (await generateSvgImage(layout, createInitialImageExportSettings(layout),
        legendFontExternalRenderSpec(resolveLegendFontPreset('neutral')))).bounds.artwork
    }
    const inside = await boundsWith(UNIT)
    expect(await boundsWith({ x: 0, y: -3, width: 1, height: 9 })).toEqual(inside)
    expect(await boundsWith({ x: 0, y: -3, width: 5, height: 9 })).toEqual({ ...inside, maxX: 5 })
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
        // Both ways of saying it, for programs that read only one of them.
        expect([text.getAttribute('font-variant'), text.getAttribute('style')]).toEqual(['none', expect.stringMatching(/font-variant-ligatures: ?none/)])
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

  describe('with a desk', () => {
    const font = legendFontExternalRenderSpec(resolveLegendFontPreset('neutral'))
    beforeEach(() => {
      pick = () => undefined
      ;(window.SVGElement.prototype as unknown as Record<string, unknown>).getComputedTextLength = () => 1
      vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync('.' + url)))
    })
    const named = (change: (layout: ReturnType<typeof layoutWithLegend>) => void = () => {}) => {
      const layout = layoutWithLegend(MARK)
      layout.metadata.name = 'Name'; layout.metadata.author = 'Author'
      change(layout)
      return layout
    }
    const settingsOf = (layout: ReturnType<typeof layoutWithLegend>, desk: Partial<ImageDeskSettings> = {}, more: Partial<ImageExportSettings> = {}): ImageExportSettings => ({
      ...createInitialImageExportSettings(layout), padding: 7, background: 'transparent', showTitleInImage: true, showAuthorInImage: true,
      case: { show: true, range: 'auto', tagIds: [] }, desk: { ...INITIAL_IMAGE_DESK, show: true, ...desk }, ...more })
    const draw = async (layout = named(), desk: Partial<ImageDeskSettings> = {}, more: Partial<ImageExportSettings> = {}) => {
      const result = await generateSvgImage(layout, settingsOf(layout, desk, more), font)
      // As HTML: jsdom writes the namespace of the root twice, which is no XML.
      return { ...result, svg: new DOMParser().parseFromString(result.svgText, 'text/html').querySelector('svg')! }
    }
    const order = (text: string, marks: string[]) => {
      const places = marks.map(mark => text.indexOf(mark))
      expect([marks.filter((_, index) => places[index] < 0), places]).toEqual([[], places.toSorted((a, b) => a - b)])
    }

    it('draws it from its own numbers and in its order, the names above the light', async () => {
      const layout = named(), { svgText, bounds } = await draw(layout)
      order(svgText, ['data-desk="light-wood"', 'data-desk-wood', 'data-desk-shadow="mat"', 'data-desk-mat=', 'data-desk-leather', 'data-desk-stitching', 'data-desk-shadow="keyboard"', 'data-layer="cases"',
        'data-layer="case-surface"', 'data-desk-rim', 'data-desk-shadow="keysInCase"', 'data-layer="bodies"', 'data-desk-key-tones', 'data-layer="legends"', 'data-desk-shadow="mouse"',
        'data-layer="daylight"', 'data-export-metadata="title"', 'data-export-metadata="author"'])
      expect(svgText).not.toContain('data-export-background')
      expect((await draw(layout)).svgText).toBe(svgText)
      // Measured far larger than it is, a legend moves the edges of a plain image only.
      pick = legendText({ x: -50, y: -50, width: 100, height: 100 })
      expect((await draw(layout)).bounds.viewBox).toEqual(bounds.viewBox)
      pick = () => undefined
      expect(await generateSvgImage(layout, settingsOf(layout, { mat: '800x400' }), font, { pngWidth: 2560 })).toMatchObject({ bounds: { width: 2560, height: 1440 } })
    })
    it.each([['light-wood', 6], ['dark-wood', 6], ['white', 5], ['black', 5]] as const)('has no other filter than a blur and no other picture than its own (%s)', async (color, pictures) => {
      const { svg, svgText } = await draw(named(), { color })
      expect(svgText).not.toMatch(/<(pattern|script|foreignObject|feImage|feTurbulence|mask|style|a)[ >]/)
      const filters = [...svg.querySelectorAll('filter')]
      expect(filters.length).toBeGreaterThan(0)
      for (const filter of filters) expect([...filter.children].map(child => child.tagName)).toEqual(['feGaussianBlur'])
      const known = new Set(readdirSync('src/shared/desk-images').filter(file => /\.(jpg|webp)$/.test(file)).map(file =>
        `data:image/${file.endsWith('jpg') ? 'jpeg' : 'webp'};base64,${readFileSync('src/shared/desk-images/' + file).toString('base64')}`))
      const drawn = [...svg.querySelectorAll('image')].map(image => image.getAttribute('href')!)
      expect(drawn.filter(href => !known.has(href)).map(href => href.slice(0, 40))).toEqual([])
      // Each is in the image once, however often it is used.
      expect([drawn.length, new Set(drawn).size]).toEqual([pictures, pictures])
      for (const element of svg.querySelectorAll('*')) for (const { name, value } of element.attributes) {
        if (/href$/.test(name) && element.tagName !== 'image') expect(value).toMatch(/^#/)
        for (const [, target] of value.matchAll(/url\(([^)]*)\)/g)) expect(svg.querySelector(target.replace(/["']/g, ''))).not.toBeNull()
      }
    })
    it('refers only to what is in the image, and gives no id twice', async () => {
      for (const more of [{}, { case: { show: false, range: 'auto', tagIds: [] } }] as const) for (const background of ['#E8E8E8', '#26364F']) {
        const { svg } = await draw(named(layout => { layout.appearance.backgroundColor = background }), {}, more)
        const known = [...svg.querySelectorAll('[id]')].map(element => element.id)
        expect(new Set(known).size).toBe(known.length)
        for (const use of svg.querySelectorAll('use')) expect(known).toContain(use.getAttribute('href')!.slice(1))
      }
    })
    it('blurs two shadows for each thing, none of them cut by its filter', async () => {
      const framed = (await draw()).svg, bare = (await draw(named(), {}, { case: { show: false, range: 'auto', tagIds: [] } })).svg
      const names = (svg: Element) => [...svg.querySelectorAll('[data-desk-shadow]')].map(element => element.getAttribute('data-desk-shadow'))
      expect([names(framed), names(bare)]).toEqual([['mat', 'keyboard', 'keysInCase', 'mouse'], ['mat', 'keys', 'mouse']])
      for (const shadow of [...framed.querySelectorAll('[data-desk-shadow]'), ...bare.querySelectorAll('[data-desk-shadow]')]) {
        const specs = DESK_SHADOWS[shadow.getAttribute('data-desk-shadow') as keyof typeof DESK_SHADOWS], filters = [...shadow.querySelectorAll('filter')]
        expect(filters.map(filter => Number(filter.firstElementChild!.getAttribute('stdDeviation')))).toEqual(specs.map(spec => spec.blur))
        const wide = filters.map(filter => ['x', 'y', 'width', 'height'].map(name => Number(filter.getAttribute(name))))
        // One box around the shape: what the two filters leave around it differs by what they need.
        const shape = wide.map(([x, y, w, h], index) => { const room = shadowReach(specs[index]); return [x + room, y + room, w - 2 * room, h - 2 * room].map(value => Math.round(value * 1e3) / 1e3 + 0) })
        expect(shape[0]).toEqual(shape[1])
        expect(Math.min(shape[0][2], shape[0][3])).toBeGreaterThan(0)
      }
    })
    it('lays the shadow of the keys over the plates of the groups, with and without a case', async () => {
      const layout = named(item => { item.groups.push({ id: 'g', name: 'Group', color: '#C9B5DD' }); item.keys[0].groupId = 'g' })
      for (const [show, shadow] of [[true, 'keysInCase'], [false, 'keys']] as const) {
        const { svgText } = await draw(layout, {}, { showGroups: true, case: { show, range: 'auto', tagIds: [] } })
        order(svgText, ['data-group-background', `data-desk-shadow="${shadow}"`, 'data-layer="bodies"', 'data-layer="groups"'])
      }
    })
    it.each([['600x300', 2, 2], ['800x300', 3, 2], ['800x400', 3, 3], ['900x400', 3, 3]] as const)('lays the leather on a mat of %s mm side by side, never mirrored, and cuts it to the mat', async (mat, columns, rows) => {
      const { svg } = await draw(named(), { mat }), leather = svg.querySelector('[data-desk-leather]')!, tiles = [...leather.querySelectorAll(':scope > g > use')]
      const edge = svg.querySelector('[data-desk-mat]')!, [left, top] = ['x', 'y'].map(name => Number(edge.getAttribute(name))), wide = 300 / 19.05, high = wide * 9 / 16
      expect(tiles.map(tile => [Number(tile.getAttribute('x')), Number(tile.getAttribute('y'))])).toEqual(Array.from({ length: columns * rows }, (_, index) =>
        [expect.closeTo(left + index % columns * wide, 3), expect.closeTo(top + Math.floor(index / columns) * high, 3)]))
      expect(tiles.some(tile => tile.hasAttribute('transform'))).toBe(false)
      const clip = svg.querySelector(/#[^)]+/.exec(leather.getAttribute('clip-path')!)![0])!.firstElementChild!
      expect(Number(clip.getAttribute('width'))).toBeCloseTo(Number(edge.getAttribute('width')) - .07, 3)
      expect(Number(clip.getAttribute('rx'))).toBeGreaterThan(0)
      expect(columns * wide).toBeGreaterThanOrEqual(Number(edge.getAttribute('width')) - 1e-3)
      expect(rows * high).toBeGreaterThanOrEqual(Number(edge.getAttribute('height')) - 1e-3)
    })
    it('lays one light over a light mat, and a weaker one on a dark mat', async () => {
      const withMat = async (background: string) => (await draw(named(layout => { layout.appearance.backgroundColor = background }))).svg
      const light = await withMat('#E8E8E8'), dark = await withMat('#26364F')
      expect([light.querySelector('[data-desk-mat-light]'), light.querySelector('[data-layer="daylight"]')!.getAttribute('opacity')]).toEqual([null, '0.18'])
      const strength = (selector: string) => Number(dark.querySelector(selector + ' use[opacity]')!.getAttribute('opacity'))
      expect(strength('[data-layer="daylight"]')).toBe(.18)
      expect(strength('[data-desk-mat-light]')).toBeLessThan(.12)
      // What lies on the mat has the full light: the case and the mouse are in the part that is left to it.
      expect([...dark.querySelectorAll('[data-layer="daylight"] > clipPath > use')].map(use => use.getAttribute('href'))).toEqual(['#image-export-v1-desk-cases', '#image-export-v1-desk-mouse'])
    })
    it('draws the names once, without a shadow', async () => {
      const { svg } = await draw(named(), { color: 'dark-wood' }), names = [...svg.querySelectorAll('[data-export-metadata]')]
      expect(names.map(name => [name.getAttribute('fill'), name.id, name.parentElement!.children.length])).toEqual([['#FFFFFF', '', 1], ['#FFFFFF', '', 1]])
    })
    it('fails as a failed load when a picture does not come, and works again afterwards', async () => {
      const failures = [async () => { throw new TypeError('Failed to fetch') }, async () => new Response('', { status: 404 }), async () => new Response('<!doctype html>')]
      for (const failure of failures) {
        vi.stubGlobal('fetch', failure)
        await expect(draw()).rejects.toMatchObject({ issues: [{ severity: 'error', code: 'image.code_load_failed' }] })
      }
      vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync('.' + url)))
      expect((await draw()).svgText).toContain('data-desk-wood')
    })
  })

  it('writes the final svg size and viewBox without float noise', async () => {
    const result = await exportWith(MARK, legendText({ x: Math.fround(.1), y: Math.fround(.2), width: Math.fround(.8), height: Math.fround(1.2300001) }))
    const root = /<svg[^>]*>/.exec(result.svgText)![0]
    expect(root).toMatch(/ width="\d+(\.\d{1,4})?"/)
    expect(root).toMatch(/ height="\d+(\.\d{1,4})?"/)
    expect(/viewBox="([^"]+)"/.exec(root)![1].split(' ').every(value => /^-?\d+(\.\d{1,4})?$/.test(value))).toBe(true)
  })
})
