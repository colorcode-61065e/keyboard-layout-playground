import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import type { Bounds } from '../geometry/rect'
import { uToMm } from '../units/measurement'
import { layoutPrintPages, PRINT_PAPERS, printPixelsToMm } from './pageLayout'
import type { PrintLayoutInput, PrintPaper } from './pageLayout'

const size = (width: number, height: number, minX = 0, minY = 0): Bounds => ({ minX, minY, maxX: minX + width, maxY: minY + height })
function layoutOf(input: Partial<PrintLayoutInput> & Pick<PrintLayoutInput, 'artwork'>) {
  const result = layoutPrintPages({ paper: 'a4', orientation: 'auto', ...input })
  if (result.status !== 'ok') throw new Error(`${result.pageCount} pages`)
  return result.layout
}
const names = (layout: ReturnType<typeof layoutOf>) => layout.pages.map(page => page.name)

describe('print page layout', () => {
  it('prints 225 image pixels as 1u', () => {
    expect(printPixelsToMm(225)).toBeCloseTo(uToMm(1), 12)
  })

  it.each([
    ['a4', 'landscape', 277, 172], ['a4', 'portrait', 190, 259], ['a3', 'landscape', 400, 259],
    ['a3', 'portrait', 277, 382], ['letter', 'landscape', 259.4, 177.9], ['letter', 'portrait', 195.9, 241.4],
  ] as const)('leaves %s %s an artwork area of %s × %s mm', (paper, orientation, width, height) => {
    const { artworkArea: area, footerArea, pageWidth, pageHeight } = layoutOf({ paper, orientation, artwork: size(50, 50) })
    expect(area.maxX - area.minX).toBeCloseTo(width, 9)
    expect(area.maxY - area.minY).toBeCloseTo(height, 9)
    expect(footerArea).toEqual({ minX: 10, minY: area.maxY, maxX: pageWidth - 10, maxY: pageHeight - 10 })
    expect(footerArea.maxY - footerArea.minY).toBeCloseTo(18, 9)
  })

  it.each([
    [167.9, 103, 'a4', 'landscape', 1, 1], [266.7, 138.15, 'a4', 'landscape', 1, 1],
    [266.7, 138.15, 'letter', 'landscape', 1, 2], [457.2, 114.3, 'a4', 'landscape', 1, 2],
    [457.2, 114.3, 'a3', 'landscape', 1, 2], [457.2, 114.3, 'letter', 'landscape', 1, 2],
    [100, 400, 'a4', 'portrait', 2, 1],
  ] as const)('puts %s × %s mm on %s %s, %s × %s', (width, height, paper, orientation, rows, columns) => {
    const layout = layoutOf({ paper, artwork: size(width, height) })
    expect(layout).toMatchObject({ orientation, rows, columns })
    expect(layout.pages).toHaveLength(rows * columns)
  })

  it.each([[277, 1], [277.0005, 1], [277.1, 2], [544, 2], [544.0005, 2], [544.1, 3]])('splits a width of %s mm into %s columns', (width, columns) => {
    expect(layoutOf({ orientation: 'landscape', artwork: size(width, 50) }).columns).toBe(columns)
  })

  it('overlaps neighbours by 10mm, leaves no gap and centres the artwork', () => {
    const artwork = size(600, 400, -37.5, 12.25)
    const { pages, rows, columns } = layoutOf({ orientation: 'landscape', artwork })
    expect([rows, columns]).toEqual([3, 3])
    expect(pages.map(page => page.name)).toEqual(['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'C1', 'C2', 'C3'])
    for (let row = 0; row < rows; row += 1) for (let column = 0; column < columns; column += 1) {
      const page = pages[row * columns + column].artwork
      if (column > 0) expect(pages[row * columns + column - 1].artwork.maxX - page.minX).toBeCloseTo(10, 9)
      if (row > 0) expect(pages[(row - 1) * columns + column].artwork.maxY - page.minY).toBeCloseTo(10, 9)
    }
    const first = pages[0].artwork, last = pages.at(-1)!.artwork
    expect(artwork.minX - first.minX).toBeCloseTo(last.maxX - artwork.maxX, 9)
    expect(artwork.minY - first.minY).toBeCloseTo(last.maxY - artwork.maxY, 9)
    expect(first.minX).toBeLessThanOrEqual(artwork.minX)
    expect(first.minY).toBeLessThanOrEqual(artwork.minY)
  })

  it('leaves out pages where nothing is drawn, without renaming the others', () => {
    // Three columns exactly: 0–277, 267–544, 534–811.
    const artwork = size(811, 172), orientation = 'landscape'
    const layout = layoutOf({ orientation, artwork, drawn: [size(100, 20), size(100, 20, 711)] })
    expect(names(layout)).toEqual(['A1', 'A3'])
    expect(layout.columns).toBe(3)
    // Touching the edges of A2 is not being on it.
    expect(names(layoutOf({ orientation, artwork, drawn: [size(267, 20), size(267, 20, 544)] }))).toEqual(['A1', 'A3'])
    expect(names(layoutOf({ orientation, artwork, drawn: [size(267.1, 20)] }))).toEqual(['A1', 'A2'])
    expect(names(layoutOf({ orientation, artwork, drawn: [] }))).toEqual([])
    expect(names(layoutOf({ orientation, artwork }))).toEqual(['A1', 'A2', 'A3'])
  })

  it('chooses the orientation before leaving pages out', () => {
    // 2 portrait or 3 landscape pages. What is drawn lies in the portrait overlap, but on one landscape page alone.
    const layout = layoutOf({ artwork: size(100, 400), drawn: [size(10, 10, 0, 195)] })
    expect(layout.orientation).toBe('portrait')
    expect(names(layout)).toEqual(['A1', 'B1'])
    expect(names(layoutOf({ orientation: 'landscape', artwork: size(100, 400), drawn: [size(10, 10, 0, 195)] }))).toEqual(['B1'])
  })

  it('names rows after Z with two letters', () => {
    const layout = layoutOf({ orientation: 'landscape', artwork: size(50, 162 * 28 + 10) })
    expect([layout.pages[25].name, layout.pages[26].name, layout.pages[27].name]).toEqual(['Z1', 'AA1', 'AB1'])
  })

  it('makes 50 pages and refuses 51, counting only the pages left', () => {
    const tall = (pages: number) => size(50, 162 * pages + 10)
    const plan = (pages: number, drawn?: Bounds[]) => layoutPrintPages({ paper: 'a4', orientation: 'landscape', artwork: tall(pages), drawn })
    expect(plan(50)).toMatchObject({ status: 'ok', layout: { rows: 50 } })
    expect(plan(51)).toEqual({ status: 'too-many-pages', pageCount: 51, maxPages: 50 })
    expect(plan(80, [size(50, 162 * 50)])).toMatchObject({ status: 'ok', layout: { rows: 80 } })
    expect(plan(80, [size(50, 162 * 50 + 1)])).toMatchObject({ status: 'too-many-pages', pageCount: 51 })
  })

  it('answers at once for keys placed very far apart', () => {
    const artwork = size(1e9, 1e9)
    expect(layoutPrintPages({ paper: 'a4', orientation: 'auto', artwork }).status).toBe('too-many-pages')
    expect(layoutOf({ artwork, drawn: [size(19, 19), size(19, 19, 1e9 - 19, 1e9 - 19)] }).pages).toHaveLength(2)
  })

  it('keeps exactly the pages that show something, whatever is drawn', () => {
    const rect = fc.tuple(fc.integer({ min: 0, max: 900 }), fc.integer({ min: 0, max: 600 }), fc.integer({ min: 1, max: 400 }), fc.integer({ min: 1, max: 400 }))
    fc.assert(fc.property(fc.array(rect, { maxLength: 8 }), fc.constantFrom<PrintPaper>('a4', 'a3', 'letter'), (rects, paper) => {
      const drawn = rects.map(([x, y, width, height]) => size(width, height, x, y))
      const artwork = size(1300, 1000)
      const all = layoutOf({ paper, artwork }).pages
      const expected = all.filter(({ artwork: page }) => drawn.some(item => item.minX < page.maxX - .001 && item.maxX > page.minX + .001
        && item.minY < page.maxY - .001 && item.maxY > page.minY + .001))
      expect(layoutOf({ paper, artwork, drawn }).pages).toEqual(expected)
    }))
  })

  it.each([size(0, 10), size(10, 0), size(-1, 10), size(NaN, 10), size(Infinity, 10)])('rejects artwork %o', artwork => {
    expect(() => layoutPrintPages({ paper: 'a4', orientation: 'auto', artwork })).toThrow(RangeError)
  })
  it('rejects a drawn rectangle that is not finite', () => {
    expect(() => layoutPrintPages({ paper: 'a4', orientation: 'auto', artwork: size(10, 10), drawn: [size(NaN, 1)] })).toThrow(RangeError)
  })
  it('offers A4, A3 and Letter', () => {
    expect(Object.keys(PRINT_PAPERS)).toEqual(['a4', 'a3', 'letter'])
  })
})
