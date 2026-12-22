/// <reference types="node" />
import { inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { deflate } from './deflate'
import { layoutPrintPages, printPixelsToMm } from './pageLayout'
import type { PrintPaper } from './pageLayout'
import { printPageMarks } from './pageMarks'
import { writePdf } from './pdfDocument'
import type { PdfImage, PdfPage } from './pdfDocument'

const page = (parts: Partial<PdfPage> = {}): PdfPage => ({ width: 297, height: 210, images: [], lines: [], texts: [], ...parts })
const image = (parts: Partial<PdfImage> = {}): PdfImage => ({ deflatedRgb: new Uint8Array([1, 2, 3]), widthPx: 1, heightPx: 1,
  x: 10, y: 10, width: 20, height: 20, ...parts })
/** One character per byte, so that string positions are byte offsets. */
const read = (pdf: Uint8Array) => Buffer.from(pdf).toString('latin1')
const pdfOf = (parts: Partial<PdfPage>) => read(writePdf([page(parts)]))
const PAGE_SIZES: readonly (readonly [PrintPaper, number, number])[] = [['a4', 595.276, 841.89], ['a3', 841.89, 1190.551], ['letter', 612, 792]]

describe('PDF writer', () => {
  it.each(PAGE_SIZES)('gives %s pages the size of the paper', (paper, short, long) => {
    for (const orientation of ['portrait', 'landscape'] as const) {
      const result = layoutPrintPages({ paper, orientation, artwork: { minX: 0, minY: 0, maxX: 50, maxY: 50 } })
      if (result.status !== 'ok') throw new Error('too many pages')
      const { pageWidth: width, pageHeight: height } = result.layout
      const box = read(writePdf([page({ width, height })])).match(/\/MediaBox \[0 0 (\S+) (\S+)\]/)!.slice(1).map(Number)
      const expected = orientation === 'portrait' ? [short, long] : [long, short]
      expect(box).toEqual(expected.map(value => expect.closeTo(value, 3)))
    }
  })

  it('places an image at actual size, from the top-left corner', () => {
    const [width, height] = [printPixelsToMm(3272), printPixelsToMm(2032)]
    const text = pdfOf({ images: [image({ widthPx: 3272, heightPx: 2032, x: 10, y: 10, width, height })] })
    // 3272px at 0.24pt; the lower edge is 210mm less the 10mm margin and the height of the image.
    expect(text).toContain('q 785.28 0 0 487.68 28.3465 79.2491 cm /Im0 Do Q')
    expect(text).toContain('/Width 3272 /Height 2032 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length 3')
  })

  it('writes several images, or none, on one page', () => {
    expect(pdfOf({ images: [image(), image()] })).toMatch(/\/XObject << \/Im0 \d+ 0 R \/Im1 \d+ 0 R >>/)
    expect(pdfOf({})).toContain('/XObject <<  >>')
  })

  it('writes lines and text from the top-left corner', () => {
    const text = pdfOf({ height: 254, lines: [{ x1: 0, y1: 0, x2: 25.4, y2: 254, width: 2.54, dash: 1.27 }, { x1: 0, y1: 0, x2: 1, y2: 0, width: 2.54 }],
      texts: [{ x: 25.4, y: 25.4, sizePt: 7, text: 'a (b) \\' }] })
    expect(text).toContain('7.2 w [3.6] 0 d 0 720 m 72 0 l S')
    expect(text).toContain('7.2 w [] 0 d 0 720 m')
    expect(text).toContain('BT /F1 7 Tf 72 648 Td (a \\(b\\) \\\\) Tj ET')
  })

  it('has correct byte offsets, whatever bytes the images hold', async () => {
    const deflatedRgb = await deflate(new Uint8Array(3000).map((_, index) => index * 37))
    const text = read(writePdf([page({ images: [image({ deflatedRgb })] }), page({ images: [image()] })], '日本語'))
    expect(text.startsWith('%PDF-1.6\n')).toBe(true)
    expect(text.endsWith('%%EOF\n')).toBe(true)
    const start = Number(text.match(/startxref\n(\d+)\n%%EOF\n$/)![1])
    const [, count, entries] = text.slice(start).match(/^xref\n0 (\d+)\n0000000000 65535 f \n((?:\d{10} 00000 n \n)+)trailer\n/)!
    const offsets = entries.match(/\d{10}(?= 00000)/g)!.map(Number)
    expect(offsets).toHaveLength(Number(count) - 1)
    offsets.forEach((offset, index) => expect(text.slice(offset).startsWith(`${index + 1} 0 obj\n`)).toBe(true))
    expect(text).toContain(`/Size ${count} `)
    const streams = [...text.matchAll(/\/Length (\d+) >>\nstream\n/g)]
    expect(streams).toHaveLength(4)
    for (const match of streams) expect(text.slice(match.index + match[0].length + Number(match[1])).startsWith('\nendstream\nendobj\n')).toBe(true)
  })

  it('asks for no scaling and holds no font', () => {
    const text = pdfOf({ texts: [{ x: 10, y: 10, sizePt: 7, text: 'A1' }] })
    expect(text).toContain('/ViewerPreferences << /PrintScaling /None >>')
    expect(text).toContain('/BaseFont /Helvetica')
    expect(text).not.toContain('FontFile')
  })

  it('keeps a Japanese title readable, and leaves an empty one out', () => {
    const titleOf = (title: string) => {
      const hex = read(writePdf([page()], title)).match(/\/Title <([0-9A-F]+)>/)?.[1]
      return hex && new TextDecoder('utf-16be').decode(Buffer.from(hex, 'hex'))
    }
    const title = '自作キーボード (v2) \\ 𠮷'
    expect(titleOf(title)).toBe(title)
    expect(titleOf('a\ud800b')).toBe('a\ufffdb')
    expect(titleOf('')).toBeUndefined()
    expect(pdfOf({})).toContain('/Producer (Keyboard Layout Playground)')
  })

  it.each(['キー', 'é', 'a\nb', '\u007f'])('refuses the text %j instead of replacing it', text => {
    expect(() => pdfOf({ texts: [{ x: 0, y: 0, sizePt: 7, text }] })).toThrow(RangeError)
  })

  it.each<[string, Partial<PdfPage>]>([
    ['page width', { width: 0 }], ['page height', { height: NaN }],
    ['image position', { images: [image({ x: Infinity })] }], ['image width', { images: [image({ width: 0 })] }],
    ['image height', { images: [image({ height: -1 })] }], ['image size that rounds to zero', { images: [image({ width: 1e-7 })] }],
    ['image pixels', { images: [image({ widthPx: 0 })] }], ['part of a pixel', { images: [image({ heightPx: 1.5 })] }],
    ['image without data', { images: [image({ deflatedRgb: new Uint8Array() })] }],
    ['line position', { lines: [{ x1: NaN, y1: 0, x2: 1, y2: 1, width: 1 }] }], ['line width', { lines: [{ x1: 0, y1: 0, x2: 1, y2: 1, width: 0 }] }],
    ['dash', { lines: [{ x1: 0, y1: 0, x2: 1, y2: 1, width: 1, dash: 0 }] }],
    ['text position', { texts: [{ x: 0, y: -Infinity, sizePt: 7, text: '' }] }], ['text size', { texts: [{ x: 0, y: 0, sizePt: 0, text: '' }] }],
    ['number too large to write out', { texts: [{ x: 1e21, y: 0, sizePt: 7, text: '' }] }],
  ])('refuses an invalid %s', (_, parts) => {
    expect(() => pdfOf(parts)).toThrow(RangeError)
  })
  it('refuses a document without pages', () => {
    expect(() => writePdf([])).toThrow(RangeError)
  })

  it('writes no number in exponent form', () => {
    const text = pdfOf({ lines: [{ x1: 1e-7, y1: 210, x2: -1e-7, y2: 1e19, width: .2 }] })
    expect(text).toMatch(/ 0 0 m 0 -\d+(\.\d+)? l S/)
    expect(text).not.toMatch(/\d[eE][+-]?\d/)
  })

  it('writes the marks of a page', () => {
    const result = layoutPrintPages({ paper: 'letter', orientation: 'auto', artwork: { minX: 0, minY: 0, maxX: 457.2, maxY: 114.3 } })
    if (result.status !== 'ok') throw new Error('too many pages')
    const { pageWidth: width, pageHeight: height } = result.layout
    const text = read(writePdf(printPageMarks(result.layout).map(marks => page({ width, height, ...marks }))))
    expect(text).toContain('/Count 2 ')
    expect(text).toContain('(A2 \\(row 1/1, column 2/2\\)  page 2/2  Letter landscape)')
  })
})

describe('deflate', () => {
  it('writes the zlib format', async () => {
    const bytes = new Uint8Array(100_000).map((_, index) => index % 251)
    const compressed = await deflate(bytes)
    expect(compressed.length).toBeLessThan(bytes.length)
    expect(new Uint8Array(inflateSync(compressed))).toEqual(bytes)
    expect(inflateSync(await deflate(new Uint8Array()))).toHaveLength(0)
  })
})
