// @vitest-environment jsdom
/// <reference types="node" />
import { Blob as NodeBlob } from 'node:buffer'
import { inflateSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createDefaultBoard, createDefaultEncoder, createDefaultGroup, createDefaultKey, createDefaultLayout, createDefaultTrackball } from '../../../core/model/defaults'
import type { PrintLayout } from '../../../core/print/pageLayout'
import { createInitialImageExportSettings } from '../../../core/rendering/imageExport'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { PartVisual } from '../rendering/PartVisual'
import { LEGEND_FONT_PRESETS, resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'
import { createPrintPdf, layoutPrintArtwork, preparePrintArtwork } from './printPdf'
import type { CreatePrintPdfOptions, PrintArtwork } from './printPdf'
import { ImageExportFailure } from './svgImageExport'
import type { generateSvgImage } from './svgImageExport'

vi.mock('../../../styles/fonts-ja.css', () => ({}))

const neutral = resolveLegendFontPreset('neutral')
const neoRetro = LEGEND_FONT_PRESETS.find(font => font.id === 'neo-retro')!
const code = (expected: string) => ({ issues: [expect.objectContaining({ code: expected })] })

function fixture() {
  const layout = createDefaultLayout({ name: '自作' })
  layout.metadata.author = 'A'
  const key = createDefaultKey({ id: 'key', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
  key.legend.text.center = 'A'
  layout.keys = [key]
  return layout
}
/** `width` × `height` mm of artwork drawn all over. */
const artworkOf = (width: number, height: number, parts: Partial<PrintArtwork> = {}): PrintArtwork => ({ svg: new Blob(['<svg/>']),
  bounds: { minX: 0, minY: 0, maxX: width, maxY: height }, content: { minX: 0, minY: 0, maxX: width, maxY: height }, layoutName: '', issues: [], ...parts })
function layoutOf(artwork: PrintArtwork): PrintLayout {
  const result = layoutPrintArtwork(artwork, { paper: 'a4', orientation: 'landscape' })
  if (result.status !== 'ok') throw new Error('too many pages')
  return result.layout
}

/** A canvas of plain white, which records what is drawn. */
function fakes(alpha = 255) {
  const sizes: number[][] = []
  const context = { fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn(), fillText: vi.fn(), measureText: (text: string) => ({ width: text.length * 20 }),
    getImageData: vi.fn((_x: number, _y: number, width: number, height: number) => {
      sizes.push([width, height])
      const data = new Uint8ClampedArray(width * height * 4).fill(255)
      data[3] = alpha
      return { data }
    }) }
  const canvas = { width: 300, height: 150, getContext: (): unknown => context }
  const image = { src: '', decode: vi.fn(async () => {}), removeAttribute: vi.fn() }
  const options: CreatePrintPdfOptions = { createCanvas: () => canvas as unknown as HTMLCanvasElement, createImage: () => image as unknown as HTMLImageElement }
  const cleaned = () => {
    expect([canvas.width, canvas.height]).toEqual([0, 0])
    expect(image.removeAttribute).toHaveBeenCalledWith('src')
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:print')
  }
  return { canvas, context, image, options, sizes, cleaned }
}

beforeEach(() => {
  // jsdom has no object URLs, and its Blob cannot be read as a stream.
  vi.stubGlobal('Blob', NodeBlob)
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:print'), revokeObjectURL: vi.fn() }))
})
afterEach(() => vi.unstubAllGlobals())

describe('preparing the artwork of a print', () => {
  const svg = { blob: new Blob(['svg']), svgText: '<svg/>', previewUrl: 'blob:preview', hasText: true, issues: [],
    bounds: { artwork: { minX: 0, minY: 0, maxX: 2, maxY: 1 }, viewBox: { minX: 0, minY: 0, maxX: 2, maxY: 1 }, width: 450, height: 225 },
    drawnBounds: [{ minX: 0, minY: 0, maxX: 1, maxY: 1 }] }
  const prepare = (layout = fixture(), settings = {}, preset = neutral) => {
    const generateSvg = vi.fn<typeof generateSvgImage>(async () => svg)
    const fontCss = vi.fn(async () => '@font-face{}')
    return { generateSvg, fontCss, result: preparePrintArtwork(layout, { ...createInitialImageExportSettings(layout), ...settings }, preset, { generateSvg, fontCss }) }
  }

  it('turns title, author and padding off, embeds the font and sizes the SVG for 300dpi', async () => {
    const { generateSvg, result } = prepare(fixture(), { showTitleInImage: true, showAuthorInImage: true, padding: 2, background: 'transparent', aspectRatio: '16:9',
      case: { show: true, range: 'auto', tagIds: [], color: '#FF0000' },
      desk: { show: true, color: 'black', mat: '600x300', mouse: true, aspectRatio: '1:1' } })
    await result
    expect(generateSvg).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ showTitleInImage: false, showAuthorInImage: false,
      padding: 0, background: 'transparent', aspectRatio: 'auto', case: { show: false, range: 'auto', tagIds: [] }, desk: expect.objectContaining({ show: false }) }), expect.anything(), expect.objectContaining({ pixelsPerU: 225, embeddedStyle: '@font-face{}' }))
  })

  it('gives the bounds in mm, takes drawn parts generously and keeps no object URL', async () => {
    const artwork = await prepare().result
    expect(artwork).toMatchObject({ svg: svg.blob, layoutName: '自作', bounds: { minX: 0, minY: 0, maxX: 38.1, maxY: 19.05 },
      drawn: [{ minX: -1, minY: -1, maxX: 20.05, maxY: 20.05 }] })
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview')
  })

  it('adds 1u around a coloured background only, and lays out the pages without it', async () => {
    const { generateSvg, result } = prepare(fixture(), { background: 'document', padding: 0.5 })
    generateSvg.mockResolvedValue({ ...svg, bounds: { ...svg.bounds, viewBox: { minX: -1, minY: -1, maxX: 3, maxY: 2 } } })
    expect(await result).toMatchObject({ bounds: { minX: -19.05, minY: -19.05, maxX: 57.15, maxY: 38.1 }, content: { minX: 0, minY: 0, maxX: 38.1, maxY: 19.05 } })
    expect(generateSvg.mock.calls[0][1]).toMatchObject({ padding: 1, background: 'document' })
  })

  it('fails like the image export without keys', async () => {
    const layout = fixture()
    layout.keys = []
    const { result, generateSvg } = prepare(layout)
    await expect(result).rejects.toBeInstanceOf(ImageExportFailure)
    await expect(result).rejects.toMatchObject(code('image.empty'))
    expect(generateSvg).not.toHaveBeenCalled()
  })

  it('refuses legends that would need Canvas Legend, and prints the rest', async () => {
    await expect(prepare(fixture(), {}, neoRetro).result).rejects.toMatchObject(code('image.font_unsupported_png'))
    await expect(prepare(fixture(), { showLegends: false }, neoRetro).result).resolves.toBeDefined()
  })

  it('embeds the font of group names without any legend; one that must not be embedded gives way to the system\'s', async () => {
    const layout = fixture()
    layout.groups = [createDefaultGroup('g', '修飾')]
    layout.keys[0].groupId = 'g'
    const pixel = resolveLegendFontPreset('pixel')
    const shown = prepare(layout, { showGroups: true, showLegends: false }, pixel)
    await shown.result
    expect(shown.fontCss).toHaveBeenCalledWith(pixel, expect.stringContaining('修飾'), expect.anything(), undefined)
    expect(shown.generateSvg.mock.calls[0][2].fontFamily).toContain(pixel.cssFamily)
    const system = prepare(layout, { showGroups: true, showLegends: false }, neoRetro)
    await system.result
    expect(system.fontCss).not.toHaveBeenCalled()
    expect(system.generateSvg.mock.calls[0][2].fontFamily).toBe('Helvetica, Arial, sans-serif')
    const hidden = prepare(layout, { showGroups: false, showLegends: false }, pixel)
    await hidden.result
    expect(hidden.fontCss).not.toHaveBeenCalled()
  })

  it('draws a knob as the outline of its diameter and a mark at its center, also when there are no keys', async () => {
    const layout = fixture()
    layout.keys = []
    layout.parts = [createDefaultEncoder({ id: 'encoder-1', position: { x: 2, y: 1 } })]
    const { generateSvg, result } = prepare(layout)
    await result
    const settings = generateSvg.mock.calls[0][1]
    expect(settings.partStyle).toBe('outline')
    const [part] = computeLayoutVisual(layout, { partStyle: settings.partStyle }).parts
    const host = document.createElement('div')
    host.innerHTML = renderToStaticMarkup(createElement('svg', null, createElement(PartVisual, { visual: part , resourceNamespace: "test" })))
    const circles = [...host.querySelectorAll('circle')]
    expect(circles.map(circle => [Number(circle.getAttribute('r')) * 2 * 19.05, circle.getAttribute('fill')])).toEqual([[expect.closeTo(15, 9), 'none']])
    expect([circles[0].getAttribute('cx'), circles[0].getAttribute('cy')]).toEqual(['2.5', '1.5'])
    expect(host.querySelector('[data-part-center]')?.getAttribute('d')).toMatch(/^M[\d.]+ 1\.5H[\d.]+M2\.5 [\d.]+V[\d.]+$/)
  })

  it('draws the base, the ball with its middle, and a board with its port and name as outlines, whatever the image setting of boards', async () => {
    const layout = fixture()
    layout.parts = [createDefaultTrackball({ id: 't', position: { x: 2, y: 1 } }), createDefaultBoard({ id: 'b', position: { x: 6, y: 1 } })]
    const { generateSvg, result } = prepare(layout, { showBoards: false })
    await result
    const { partStyle, showBoards } = generateSvg.mock.calls[0][1]
    const visuals = computeLayoutVisual(layout, { partStyle, showBoards }).parts
    const host = document.createElement('div')
    host.innerHTML = renderToStaticMarkup(createElement('svg', null, visuals.map((visual, index) => createElement(PartVisual, { key: index, visual, resourceNamespace: "test" }))))
    const mm = (element: Element, name: string) => Number(element.getAttribute(name)) * 19.05
    expect([...host.querySelectorAll('circle')].map(circle => mm(circle, 'r') * 2)).toEqual([expect.closeTo(34, 9)])
    expect([...host.querySelectorAll('[data-part-plate]')].map(plate => [mm(plate, 'width'), mm(plate, 'height'), plate.getAttribute('fill')]))
      .toEqual([[expect.closeTo(2.5 * 19.05, 9), expect.closeTo(2.5 * 19.05, 9), 'none'], [expect.closeTo(18, 9), expect.closeTo(33, 9), 'none']])
    expect([host.querySelectorAll('[data-part-center]').length, host.querySelector('[data-part-port]')?.getAttribute('fill'), host.querySelector('[data-part-label]')?.textContent])
      .toEqual([1, 'none', 'Pro Micro'])
  })

  it('stops before doing anything when already cancelled', async () => {
    const layout = fixture(), generateSvg = vi.fn<typeof generateSvgImage>()
    await expect(preparePrintArtwork(layout, createInitialImageExportSettings(layout), neutral, { signal: AbortSignal.abort(), generateSvg }))
      .rejects.toMatchObject({ name: 'AbortError' })
    expect(generateSvg).not.toHaveBeenCalled()
  })
})

describe('laying out a print', () => {
  it('leaves out blank pages and reports too many', () => {
    const drawn = [{ minX: 0, minY: 0, maxX: 20, maxY: 20 }, { minX: 780, minY: 0, maxX: 800, maxY: 20 }]
    expect(layoutOf(artworkOf(800, 20, { drawn })).pages.map(page => page.name)).toEqual(['A1', 'A3'])
    expect(layoutPrintArtwork(artworkOf(20000, 20), { paper: 'a4', orientation: 'auto' })).toMatchObject({ status: 'too-many-pages', maxPages: 50 })
  })
})

/** The same artwork with `margin` mm of background around it. */
const withBackground = (artwork: PrintArtwork, margin = 19.05): PrintArtwork => ({ ...artwork, bounds: { minX: artwork.content.minX - margin,
  minY: artwork.content.minY - margin, maxX: artwork.content.maxX + margin, maxY: artwork.content.maxY + margin } })

describe('the background around the artwork', () => {
  // A4 landscape shows 277 × 172mm: room for the whole margin, for a part of it, for none, and several pages.
  it.each([[200, 100], [266.7, 95.25], [277, 172], [277.0005, 100], [500, 100], [700, 400]])('changes no page of %s × %s mm', (width, height) => {
    const plain = artworkOf(width, height)
    for (const orientation of ['auto', 'landscape', 'portrait'] as const) for (const paper of ['a4', 'a3', 'letter'] as const) {
      expect(layoutPrintArtwork(withBackground(plain), { paper, orientation })).toEqual(layoutPrintArtwork(plain, { paper, orientation }))
    }
  })

  it('is drawn around the artwork, which keeps its place on the page', async () => {
    const plain = artworkOf(500, 100), wide = withBackground(plain), px = 300 / 25.4
    const drawn = async (artwork: PrintArtwork) => {
      const { context, options } = fakes()
      await createPrintPdf(artwork, layoutOf(artwork), options)
      return context.drawImage.mock.calls.map(call => call.slice(1) as number[])
    }
    const [before, after] = [await drawn(plain), await drawn(wide)]
    expect(after).toHaveLength(2)
    after.forEach(([x, y, width, height], page) => {
      expect([x + 225, y + 225]).toEqual(before[page].slice(0, 2).map(value => expect.closeTo(value, 6)))
      expect([width, height]).toEqual([500 * px + 450, 100 * px + 450].map(value => expect.closeTo(value, 6)))
    })
  }, 20000)
})

describe('creating the PDF', () => {
  it('draws each page at its own place and puts it on the paper at 25.4/300 mm per pixel', async () => {
    const { context, options, sizes, cleaned } = fakes()
    const artwork = artworkOf(500, 100), layout = layoutOf(artwork), onProgress = vi.fn()
    const blob = await createPrintPdf(artwork, layout, { ...options, onProgress })
    expect(blob.type).toBe('application/pdf')
    expect(sizes).toEqual([[3272, 2032], [3272, 2032]])
    expect(onProgress.mock.calls).toEqual([[1, 2], [2, 2]])
    const px = 300 / 25.4
    context.drawImage.mock.calls.forEach(([, x, y, width, height], index) => {
      const page = layout.pages[index].artwork
      expect([x, y, width, height]).toEqual([-page.minX * px, -page.minY * px, 500 * px, 100 * px].map(value => expect.closeTo(value, 6)))
    })
    const text = Buffer.from(await blob.arrayBuffer()).toString('latin1')
    expect(text.match(/q 785\.28 0 0 487\.68 28\.3465 79\.2491 cm/g)).toHaveLength(2)
    const start = text.indexOf('stream\n', text.indexOf('/Width 3272')) + 7
    expect(inflateSync(Buffer.from(text.slice(start), 'latin1'), { finishFlush: 2 }).length).toBe(3272 * 2032 * 3)
    cleaned()
  }, 20000)

  it('paints the paper white before the artwork', async () => {
    const { context, options } = fakes()
    const artwork = artworkOf(100, 100)
    await createPrintPdf(artwork, layoutOf(artwork), options)
    expect(context.fillStyle).toBe('#ffffff')
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 3272, 2032)
    expect(context.fillRect.mock.invocationCallOrder[0]).toBeLessThan(context.drawImage.mock.invocationCallOrder[0])
  })

  it('draws the layout name once and uses it on every page', async () => {
    const { context, options, sizes } = fakes()
    const artwork = artworkOf(500, 100, { layoutName: '長い名前'.repeat(40) })
    const text = await (await createPrintPdf(artwork, layoutOf(artwork), options)).text()
    expect(sizes).toHaveLength(3)
    expect(context.fillText).toHaveBeenCalledTimes(1)
    expect(context.fillText.mock.calls[0][0]).toMatch(/^長い名前.*…$/)
    expect(text.match(/\/Im1 \d+ 0 R/g)).toHaveLength(2)
  })

  it('stops between pages when cancelled, and cleans up', async () => {
    const { context, options, cleaned } = fakes()
    const artwork = artworkOf(500, 100), controller = new AbortController()
    await expect(createPrintPdf(artwork, layoutOf(artwork), { ...options, signal: controller.signal, onProgress: () => controller.abort() }))
      .rejects.toMatchObject({ name: 'AbortError' })
    expect(context.drawImage).toHaveBeenCalledTimes(1)
    cleaned()
  })

  it('stops waiting for the SVG when cancelled, and cleans up', async () => {
    const { image, options, cleaned } = fakes()
    image.decode.mockReturnValue(new Promise(() => {}))
    const artwork = artworkOf(100, 100), controller = new AbortController()
    const result = createPrintPdf(artwork, layoutOf(artwork), { ...options, signal: controller.signal })
    controller.abort()
    await expect(result).rejects.toMatchObject({ name: 'AbortError' })
    cleaned()
  })

  it.each([
    ['an SVG that cannot be decoded', 'image.decode_failed', ({ image }: ReturnType<typeof fakes>) => { image.decode.mockRejectedValue(new Error('decode')) }],
    ['no canvas', 'image.canvas_unavailable', ({ canvas }: ReturnType<typeof fakes>) => { canvas.getContext = () => null }],
    ['pixels that cannot be read', 'image.serialize_failed', ({ context }: ReturnType<typeof fakes>) => { context.getImageData.mockImplementation(() => { throw new Error('memory') }) }],
  ])('fails as an image export with %s, and cleans up', async (_, expected, breakIt) => {
    const all = fakes()
    breakIt(all)
    const artwork = artworkOf(100, 100)
    const result = createPrintPdf(artwork, layoutOf(artwork), all.options)
    await expect(result).rejects.toBeInstanceOf(ImageExportFailure)
    await expect(result).rejects.toMatchObject(code(expected))
    all.cleaned()
  })

  it('refuses a canvas that came back empty instead of printing it black', async () => {
    const { options } = fakes(0)
    const artwork = artworkOf(100, 100)
    await expect(createPrintPdf(artwork, layoutOf(artwork), options)).rejects.toMatchObject(code('image.canvas_unavailable'))
  })
})
