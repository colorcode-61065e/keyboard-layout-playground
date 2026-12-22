import type { Bounds } from '../geometry/rect'

/** The pages of an actual-size print. Every length is in mm; 1u = 19.05mm (core/units/measurement.ts). */
export const PRINT_PAPERS = {
  a4: { label: 'A4', width: 210, height: 297 },
  a3: { label: 'A3', width: 297, height: 420 },
  letter: { label: 'Letter', width: 215.9, height: 279.4 },
} as const
export type PrintPaper = keyof typeof PRINT_PAPERS
export type PrintOrientation = 'landscape' | 'portrait'

/** Blank edge on all four sides, for the part of the paper a printer cannot reach. */
export const PRINT_MARGIN_MM = 10
/** Artwork printed on both of two neighbouring pages, to glue them together. */
export const PRINT_OVERLAP_MM = 10
/** Strip under the artwork area, inside the margins, for the scale bars and notes. */
export const PRINT_FOOTER_MM = 18
export const PRINT_MAX_PAGES = 50
/** Float noise up to this size neither adds a page nor counts as something drawn on one. */
export const PRINT_TOLERANCE_MM = 0.001

export const PRINT_DPI = 300
/** The size at which an image of PRINT_DPI prints: 225px is 19.05mm, that is 1u. */
export function printPixelsToMm(pixels: number): number {
  return pixels * 25.4 / PRINT_DPI
}

export interface PrintPage {
  /** Position in the grid, from 0; it stays when other pages are left out. */
  readonly row: number
  readonly column: number
  /** Row letter and column number: A1, A2, B1. */
  readonly name: string
  /** The part of the artwork this page shows, in artwork coordinates. */
  readonly artwork: Bounds
}

export interface PrintLayout {
  readonly paper: PrintPaper
  readonly orientation: PrintOrientation
  readonly pageWidth: number
  readonly pageHeight: number
  /** Where the artwork goes on every page, from the page's top-left corner. */
  readonly artworkArea: Bounds
  /** Where the scale bars and notes go on every page, from the page's top-left corner. */
  readonly footerArea: Bounds
  /** Size of the grid, pages left out included. */
  readonly rows: number
  readonly columns: number
  /** The pages to print, row by row. Empty when nothing is drawn. */
  readonly pages: readonly PrintPage[]
}

export type PrintLayoutResult =
  | { readonly status: 'ok'; readonly layout: PrintLayout }
  | { readonly status: 'too-many-pages'; readonly pageCount: number; readonly maxPages: number }

export interface PrintLayoutInput {
  readonly paper: PrintPaper
  readonly orientation: PrintOrientation | 'auto'
  readonly artwork: Bounds
  /** What is drawn, in artwork coordinates: pages that show none of it are left out. Without it, all are kept. */
  readonly drawn?: readonly Bounds[]
}

type Grid = Omit<PrintLayout, 'pages'> & {
  /** Artwork coordinates of the first page's top-left corner, and the distance to the next page. */
  readonly startX: number
  readonly startY: number
  readonly stepX: number
  readonly stepY: number
}

/** A block of grid cells; the ends are exclusive. */
interface CellRange { readonly rowStart: number; readonly rowEnd: number; readonly columnStart: number; readonly columnEnd: number }

function pagesAcross(content: number, area: number): number {
  if (content <= area + PRINT_TOLERANCE_MM) return 1
  return Math.ceil((content - PRINT_OVERLAP_MM - PRINT_TOLERANCE_MM) / (area - PRINT_OVERLAP_MM))
}

function gridFor({ paper, artwork }: PrintLayoutInput, orientation: PrintOrientation): Grid {
  const { width: short, height: long } = PRINT_PAPERS[paper]
  const [pageWidth, pageHeight] = orientation === 'portrait' ? [short, long] : [long, short]
  const right = pageWidth - PRINT_MARGIN_MM, bottom = pageHeight - PRINT_MARGIN_MM
  const artworkArea = { minX: PRINT_MARGIN_MM, minY: PRINT_MARGIN_MM, maxX: right, maxY: bottom - PRINT_FOOTER_MM }
  const footerArea = { minX: PRINT_MARGIN_MM, minY: bottom - PRINT_FOOTER_MM, maxX: right, maxY: bottom }
  const areaWidth = artworkArea.maxX - artworkArea.minX, areaHeight = artworkArea.maxY - artworkArea.minY
  const columns = pagesAcross(artwork.maxX - artwork.minX, areaWidth)
  const rows = pagesAcross(artwork.maxY - artwork.minY, areaHeight)
  const stepX = areaWidth - PRINT_OVERLAP_MM, stepY = areaHeight - PRINT_OVERLAP_MM
  // The artwork sits in the middle of what the pages cover together.
  const startX = (artwork.minX + artwork.maxX - (stepX * (columns - 1) + areaWidth)) / 2
  const startY = (artwork.minY + artwork.maxY - (stepY * (rows - 1) + areaHeight)) / 2
  return { paper, orientation, pageWidth, pageHeight, artworkArea, footerArea, rows, columns, startX, startY, stepX, stepY }
}

function chooseGrid(input: PrintLayoutInput): Grid {
  if (input.orientation !== 'auto') return gridFor(input, input.orientation)
  const landscape = gridFor(input, 'landscape'), portrait = gridFor(input, 'portrait')
  const difference = portrait.rows * portrait.columns - landscape.rows * landscape.columns
    || portrait.columns - landscape.columns
  return difference < 0 ? portrait : landscape
}

/** The cells along one axis that show more of min..max than a touching edge. */
function cellsAlong(min: number, max: number, start: number, step: number, count: number): [number, number] {
  const first = Math.floor((min + PRINT_TOLERANCE_MM - start - PRINT_OVERLAP_MM) / step)
  const end = Math.ceil((max - PRINT_TOLERANCE_MM - start) / step)
  return [Math.max(0, first), Math.min(count, end)]
}

function drawnCells(grid: Grid, drawn: readonly Bounds[] | undefined): CellRange[] {
  if (!drawn) return [{ rowStart: 0, rowEnd: grid.rows, columnStart: 0, columnEnd: grid.columns }]
  return drawn.map(rect => {
    const [columnStart, columnEnd] = cellsAlong(rect.minX, rect.maxX, grid.startX, grid.stepX, grid.columns)
    const [rowStart, rowEnd] = cellsAlong(rect.minY, rect.maxY, grid.startY, grid.stepY, grid.rows)
    return { rowStart, rowEnd, columnStart, columnEnd }
  }).filter(range => range.rowStart < range.rowEnd && range.columnStart < range.columnEnd)
}

/**
 * How many cells the ranges cover together, without visiting each one: keys placed very far apart make a grid of
 * billions of cells, which must still end in 'too-many-pages' and not in a frozen page.
 */
function countCells(ranges: readonly CellRange[]): number {
  const byColumn = [...ranges].sort((a, b) => a.columnStart - b.columnStart)
  const edges = [...new Set(ranges.flatMap(range => [range.rowStart, range.rowEnd]))].sort((a, b) => a - b)
  let total = 0
  for (let index = 0; index + 1 < edges.length; index += 1) {
    let columns = 0, covered = 0
    for (const range of byColumn) {
      if (range.rowStart > edges[index] || range.rowEnd <= edges[index]) continue
      columns += Math.max(0, range.columnEnd - Math.max(covered, range.columnStart))
      covered = Math.max(covered, range.columnEnd)
    }
    total += columns * (edges[index + 1] - edges[index])
  }
  return total
}

/** A1, B3; after Z the rows go on with AA. */
function pageName(row: number, column: number): string {
  let letters = ''
  for (let rest = row + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) letters = String.fromCharCode(65 + (rest - 1) % 26) + letters
  return letters + (column + 1)
}

function pagesOf(grid: Grid, ranges: readonly CellRange[]): PrintPage[] {
  const cells = new Map<string, { row: number; column: number }>()
  for (const range of ranges) for (let row = range.rowStart; row < range.rowEnd; row += 1) {
    for (let column = range.columnStart; column < range.columnEnd; column += 1) cells.set(row + ',' + column, { row, column })
  }
  return [...cells.values()].sort((a, b) => a.row - b.row || a.column - b.column).map(({ row, column }) => {
    const minX = grid.startX + column * grid.stepX, minY = grid.startY + row * grid.stepY
    return { row, column, name: pageName(row, column),
      artwork: { minX, minY, maxX: minX + grid.stepX + PRINT_OVERLAP_MM, maxY: minY + grid.stepY + PRINT_OVERLAP_MM } }
  })
}

function checkInput({ artwork, drawn = [] }: PrintLayoutInput) {
  for (const { minX, minY, maxX, maxY } of [artwork, ...drawn]) {
    if (![minX, minY, maxX, maxY, maxX - minX, maxY - minY].every(Number.isFinite) || maxX < minX || maxY < minY) {
      throw new RangeError('Print bounds must be finite, with each minimum before its maximum.')
    }
  }
  if (artwork.maxX === artwork.minX || artwork.maxY === artwork.minY) throw new RangeError('The artwork to print must have a size.')
}

/** Splits the artwork over pages at actual size. */
export function layoutPrintPages(input: PrintLayoutInput): PrintLayoutResult {
  checkInput(input)
  const grid = chooseGrid(input)
  const ranges = drawnCells(grid, input.drawn)
  const pageCount = countCells(ranges)
  if (pageCount > PRINT_MAX_PAGES) return { status: 'too-many-pages', pageCount, maxPages: PRINT_MAX_PAGES }
  const { paper, orientation, pageWidth, pageHeight, artworkArea, footerArea, rows, columns } = grid
  return { status: 'ok', layout: { paper, orientation, pageWidth, pageHeight, artworkArea, footerArea, rows, columns,
    pages: pagesOf(grid, ranges) } }
}
