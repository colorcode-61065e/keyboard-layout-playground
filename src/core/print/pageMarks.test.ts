import { describe, expect, it } from 'vitest'
import type { Bounds } from '../geometry/rect'
import { layoutPrintPages } from './pageLayout'
import type { PrintLayout, PrintLayoutInput } from './pageLayout'
import { printPageMarks } from './pageMarks'
import type { PageMarks } from './pageMarks'
import type { PdfLine, PdfText } from './pdfDocument'

// Advance widths of the standard Helvetica for U+0020–U+007E, in 1/1000 em.
const HELVETICA = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667,
  778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222,
  500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584]
const MM_PER_PT = 25.4 / 72

const size = (width: number, height: number, minX = 0, minY = 0): Bounds => ({ minX, minY, maxX: minX + width, maxY: minY + height })
function layoutOf(width: number, height: number, input: Partial<PrintLayoutInput> = {}): PrintLayout {
  const result = layoutPrintPages({ paper: 'a4', orientation: 'landscape', artwork: size(width, height), ...input })
  if (result.status !== 'ok') throw new Error('too many pages')
  return result.layout
}
function textBounds({ x, y, sizePt, text }: PdfText): Bounds {
  const width = [...text].reduce((sum, character) => sum + HELVETICA[character.charCodeAt(0) - 32], 0) / 1000
  const em = sizePt * MM_PER_PT
  return { minX: x, maxX: x + width * em, minY: y - .718 * em, maxY: y + .207 * em }
}
function lineBounds({ x1, y1, x2, y2, width }: PdfLine): Bounds {
  // A butt cap: the stroke widens the line across its direction only.
  const across = x1 === x2 ? [width / 2, 0] : [0, width / 2]
  return { minX: Math.min(x1, x2) - across[0], maxX: Math.max(x1, x2) + across[0], minY: Math.min(y1, y2) - across[1], maxY: Math.max(y1, y2) + across[1] }
}
const inside = (inner: Bounds, outer: Bounds) => inner.minX >= outer.minX - 1e-9 && inner.maxX <= outer.maxX + 1e-9
  && inner.minY >= outer.minY - 1e-9 && inner.maxY <= outer.maxY + 1e-9
const overlaps = (a: Bounds, b: Bounds) => a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY
const dashed = (marks: PageMarks) => marks.lines.filter(line => line.dash !== undefined)
/** Centres of the crosses: a horizontal and a vertical 8mm line with the same middle. */
function crosses(marks: PageMarks) {
  const middles = (horizontal: boolean) => marks.lines.filter(line => (horizontal ? line.y1 === line.y2 : line.x1 === line.x2)
    && Math.abs(Math.hypot(line.x2 - line.x1, line.y2 - line.y1) - 8) < 1e-9).map(line => [(line.x1 + line.x2) / 2, (line.y1 + line.y2) / 2])
  const vertical = middles(false)
  return middles(true).filter(([x, y]) => vertical.some(other => Math.hypot(other[0] - x, other[1] - y) < 1e-9))
}

describe('print page marks', () => {
  it('marks the four corners of the artwork area with 5mm angles', () => {
    const layout = layoutOf(100, 100)
    const [marks] = printPageMarks(layout)
    const { minX, minY, maxX, maxY } = layout.artworkArea
    for (const [x, y, dx, dy] of [[minX, minY, 5, 5], [maxX, minY, -5, 5], [minX, maxY, 5, -5], [maxX, maxY, -5, -5]]) {
      expect(marks.lines).toContainEqual(expect.objectContaining({ x1: x, y1: y, x2: x + dx, y2: y }))
      expect(marks.lines).toContainEqual(expect.objectContaining({ x1: x, y1: y, x2: x, y2: y + dy }))
    }
    expect(dashed(marks)).toEqual([])
    expect(crosses(marks)).toEqual([])
  })

  it('draws the dashed line where the next page begins, and the crosses at one place of the artwork', () => {
    const layout = layoutOf(500, 300)
    const { artworkArea: area, pages } = layout
    expect(pages.map(page => page.name)).toEqual(['A1', 'A2', 'B1', 'B2'])
    const marks = printPageMarks(layout)
    const toArtwork = (index: number, [x, y]: number[]) => [x - area.minX + pages[index].artwork.minX, y - area.minY + pages[index].artwork.minY]
    const [right, below] = dashed(marks[0])
    expect(toArtwork(0, [right.x1, right.y1])[0]).toBeCloseTo(pages[1].artwork.minX, 9)
    expect(toArtwork(0, [below.x1, below.y1])[1]).toBeCloseTo(pages[2].artwork.minY, 9)
    expect(marks.map(page => dashed(page).length)).toEqual([2, 1, 1, 0])
    expect(marks.map(page => crosses(page).length)).toEqual([4, 4, 4, 4])
    const shared = (a: number, b: number) => crosses(marks[a]).map(point => toArtwork(a, point)).filter(point =>
      crosses(marks[b]).map(other => toArtwork(b, other)).some(other => Math.hypot(other[0] - point[0], other[1] - point[1]) < 1e-9))
    for (const [a, b] of [[0, 1], [2, 3], [0, 2], [1, 3]]) expect(shared(a, b)).toHaveLength(2)
    // A quarter and three quarters along the seam, in the middle of the 10mm overlap.
    expect(crosses(marks[0])).toContainEqual([area.maxX - 5, area.minY + 172 * .25])
    expect(crosses(marks[0])).toContainEqual([area.maxX - 5, area.minY + 172 * .75])
  })

  it('draws no seam towards a page that is left out', () => {
    const layout = layoutOf(811, 172, { drawn: [size(100, 20), size(100, 20, 711)] })
    expect(layout.pages.map(page => page.name)).toEqual(['A1', 'A3'])
    for (const marks of printPageMarks(layout)) {
      expect(dashed(marks)).toEqual([])
      expect(crosses(marks)).toEqual([])
    }
  })

  it('puts a 100mm and a 5u scale bar on every page', () => {
    for (const { lines } of printPageMarks(layoutOf(500, 100))) {
      const bars = lines.filter(line => line.width === .3)
      expect(bars.map(line => (line.x2 - line.x1) * 72 / 25.4)).toEqual([expect.closeTo(283.465, 3), expect.closeTo(270, 9)])
      const ticks = bars.map(bar => lines.filter(line => line.x1 === line.x2 && line.y2 === bar.y1).map(line => line.x1 - bar.x1))
      expect(ticks[0]).toEqual(Array.from({ length: 11 }, (_, index) => expect.closeTo(index * 10, 9)))
      expect(ticks[1]).toEqual(Array.from({ length: 6 }, (_, index) => expect.closeTo(index * 19.05, 9)))
    }
  })

  it('names the page, its place and the paper, counting the printed pages', () => {
    const notes = (layout: PrintLayout) => printPageMarks(layout).map(marks => marks.texts.map(text => text.text).slice(2))
    expect(notes(layoutOf(500, 100))[1]).toEqual(['A2 (row 1/1, column 2/2)  page 2/2  A4 landscape',
      'Print at 100% / Actual size. Turn off Fit to page.', 'Trim left edge, align to dashed line.'])
    expect(notes(layoutOf(811, 172, { drawn: [size(100, 20, 711)] }))).toEqual([
      ['A3 (row 1/1, column 3/3)  page 1/1  A4 landscape', 'Print at 100% / Actual size. Turn off Fit to page.']])
  })

  it('tells which edges to trim, only where a printed page is before', () => {
    const trims = (layout: PrintLayout) => printPageMarks(layout).map(marks => marks.texts.map(text => text.text).filter(text => text.startsWith('Trim')))
    const left = ['Trim left edge, align to dashed line.'], top = ['Trim top edge, align to dashed line.']
    expect(trims(layoutOf(500, 300))).toEqual([[], left, top, ['Trim left and top edges, align to dashed lines.']])
    // A1 and B2 only: neither has a printed page beside it.
    expect(trims(layoutOf(500, 300, { drawn: [size(50, 50), size(50, 50, 450, 250)] }))).toEqual([[], []])
  })

  it('gives the layout name room only when there is one', () => {
    const layout = layoutOf(500, 100)
    expect(printPageMarks(layout, '自作キーボード').every(marks => marks.nameArea)).toBe(true)
    for (const name of [undefined, '', ' \n']) expect(printPageMarks(layout, name).some(marks => 'nameArea' in marks)).toBe(false)
  })

  it.each((['a4', 'a3', 'letter'] as const).flatMap(paper => (['landscape', 'portrait'] as const).map(orientation => [paper, orientation] as const)))(
    'keeps the footer of %s %s inside its strip, with nothing on top of anything else', (paper, orientation) => {
      // 50 rows give the longest page names and numbers.
      const { artworkArea } = layoutOf(50, 50, { paper, orientation })
      const layout = layoutOf(50, (artworkArea.maxY - artworkArea.minY - 10) * 50 + 10, { paper, orientation })
      expect(layout.pages).toHaveLength(50)
      for (const { lines, texts, nameArea } of printPageMarks(layout, '名前')) {
        const items = [...lines.filter(line => Math.max(line.y1, line.y2) > layout.footerArea.minY).map(lineBounds), ...texts.map(textBounds), nameArea!]
        for (const item of items) expect(inside(item, layout.footerArea)).toBe(true)
        const blocks = [...texts.map(textBounds), nameArea!]
        blocks.forEach((block, index) => items.slice(0, items.length - blocks.length + index).forEach(item => expect(overlaps(block, item)).toBe(false)))
      }
    })
})
