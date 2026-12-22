import type { Bounds } from '../geometry/rect'
import { uToMm } from '../units/measurement'
import { PRINT_OVERLAP_MM, PRINT_PAPERS } from './pageLayout'
import type { PrintLayout, PrintPage } from './pageLayout'
import type { PdfLine, PdfText } from './pdfDocument'

/** What is drawn on one page besides the artwork, in mm from the page's top-left corner. */
export interface PageMarks {
  readonly lines: readonly PdfLine[]
  readonly texts: readonly PdfText[]
  /**
   * Room for the layout name, absent when it is empty. The name is placed as an image: it can be Japanese,
   * which the PDF's own text cannot show without a font inside the file.
   */
  readonly nameArea?: Bounds
}

const CORNER_MM = 5
const CROSS_ARM_MM = 4
const SEAM_CROSSES = [.25, .75]
const THIN_MM = .2
const BAR_MM = .3
const DASH_MM = 2
const SCALE_BAR_MM = 100
const SCALE_BAR_U = 5

function line(x1: number, y1: number, x2: number, y2: number, width = THIN_MM): PdfLine {
  return { x1, y1, x2, y2, width }
}

function cornerMarks({ minX, minY, maxX, maxY }: Bounds): PdfLine[] {
  return [[minX, minY, 1, 1], [maxX, minY, -1, 1], [minX, maxY, 1, -1], [maxX, maxY, -1, -1]].flatMap(([x, y, right, down]) => [
    line(x, y, x + right * CORNER_MM, y), line(x, y, x, y + down * CORNER_MM)])
}

/**
 * The dashed line is where the next page's artwork begins: that page is cut at its left or top edge and laid on it.
 * The crosses are in the middle of the overlap, at the same place of the artwork on both pages.
 */
function seamMarks(area: Bounds, page: PrintPage, isPrinted: (row: number, column: number) => boolean): PdfLine[] {
  const lines: PdfLine[] = []
  const crosses = (at: (fraction: number) => readonly [number, number]) => {
    for (const [x, y] of SEAM_CROSSES.map(at)) {
      lines.push(line(x - CROSS_ARM_MM, y, x + CROSS_ARM_MM, y), line(x, y - CROSS_ARM_MM, x, y + CROSS_ARM_MM))
    }
  }
  const besideX = (x: number) => crosses(fraction => [x, area.minY + (area.maxY - area.minY) * fraction])
  const besideY = (y: number) => crosses(fraction => [area.minX + (area.maxX - area.minX) * fraction, y])
  const { row, column } = page
  if (isPrinted(row, column - 1)) besideX(area.minX + PRINT_OVERLAP_MM / 2)
  if (isPrinted(row, column + 1)) {
    const x = area.maxX - PRINT_OVERLAP_MM
    lines.push({ ...line(x, area.minY, x, area.maxY), dash: DASH_MM })
    besideX(area.maxX - PRINT_OVERLAP_MM / 2)
  }
  if (isPrinted(row - 1, column)) besideY(area.minY + PRINT_OVERLAP_MM / 2)
  if (isPrinted(row + 1, column)) {
    const y = area.maxY - PRINT_OVERLAP_MM
    lines.push({ ...line(area.minX, y, area.maxX, y), dash: DASH_MM })
    besideY(area.maxY - PRINT_OVERLAP_MM / 2)
  }
  return lines
}

function scaleBar(x: number, y: number, step: number, steps: number, tick: number): PdfLine[] {
  return [line(x, y, x + step * steps, y, BAR_MM),
    ...Array.from({ length: steps + 1 }, (_, index) => line(x + index * step, y - tick, x + index * step, y))]
}

/** How to cut a page that is laid on the one before it; a page with none before it is not cut. */
function trimNote(left: boolean, top: boolean): string[] {
  if (left && top) return ['Trim left and top edges, align to dashed lines.']
  return left || top ? [`Trim ${left ? 'left' : 'top'} edge, align to dashed line.`] : []
}

/** The marks of every page to print, in the order of layout.pages. */
export function printPageMarks(layout: PrintLayout, layoutName = ''): PageMarks[] {
  const { artworkArea, footerArea, pages, rows, columns } = layout
  const printed = new Set(pages.map(page => page.row + ',' + page.column))
  const isPrinted = (row: number, column: number) => printed.has(row + ',' + column)
  // Inset so that the ticks, drawn around their position, stay out of the margin.
  const left = footerArea.minX + .5, top = footerArea.minY
  const notesX = left + SCALE_BAR_MM + 5
  const paper = PRINT_PAPERS[layout.paper].label + ' ' + layout.orientation
  const bars = [...scaleBar(left, top + 5, SCALE_BAR_MM / 10, 10, 2), ...scaleBar(left, top + 12.5, uToMm(1), SCALE_BAR_U, 2)]
  const barLabels: PdfText[] = [
    { x: left, y: top + 8.3, sizePt: 7, text: `${SCALE_BAR_MM} mm` },
    { x: left, y: top + 15.8, sizePt: 7, text: `${SCALE_BAR_U}u (1u = ${uToMm(1)} mm)` },
  ]
  const nameArea = layoutName.trim() === '' ? {}
    : { nameArea: { minX: notesX, minY: top + 1, maxX: footerArea.maxX, maxY: top + 6 } }
  return pages.map((page, index) => {
    const notes = [
      `${page.name} (row ${page.row + 1}/${rows}, column ${page.column + 1}/${columns})  page ${index + 1}/${pages.length}  ${paper}`,
      'Print at 100% / Actual size. Turn off Fit to page.',
      ...trimNote(isPrinted(page.row, page.column - 1), isPrinted(page.row - 1, page.column)),
    ]
    return { lines: [...cornerMarks(artworkArea), ...seamMarks(artworkArea, page, isPrinted), ...bars],
      texts: [...barLabels, ...notes.map((text, row) => ({ x: notesX, y: top + 9.3 + row * 3.5, sizePt: 6.5, text }))],
      ...nameArea }
  })
}
