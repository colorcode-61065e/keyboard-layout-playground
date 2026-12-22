/**
 * A small PDF 1.6 writer for actual-size prints: images, lines and ASCII text on pages of a given size.
 * Callers use mm from the page's top-left corner. No font goes into the file: text names the standard Helvetica.
 */
export interface PdfImage {
  /** 8-bit RGB pixels, row by row from the top, compressed with deflate (deflate.ts). */
  readonly deflatedRgb: Uint8Array
  readonly widthPx: number
  readonly heightPx: number
  /** Top-left corner and printed size. */
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface PdfLine {
  readonly x1: number
  readonly y1: number
  readonly x2: number
  readonly y2: number
  readonly width: number
  /** Length of the dashes and of the gaps between them; a solid line without it. */
  readonly dash?: number
}

export interface PdfText {
  /** Start of the baseline. */
  readonly x: number
  readonly y: number
  readonly sizePt: number
  /** Printable ASCII only. */
  readonly text: string
}

export interface PdfPage {
  readonly width: number
  readonly height: number
  /** Drawn first, under the lines and texts. */
  readonly images: readonly PdfImage[]
  readonly lines: readonly PdfLine[]
  readonly texts: readonly PdfText[]
}

const PRODUCER = 'Keyboard Layout Playground'
const encoder = new TextEncoder()

/** A PDF number: never in exponent form, which PDF does not have. */
function pdfNumber(value: number): string {
  // From 1e21 on toFixed itself writes an exponent.
  if (!Number.isFinite(value) || Math.abs(value) >= 1e21) throw new RangeError(`A PDF cannot hold the number ${value}.`)
  const text = value.toFixed(4).replace(/\.?0+$/, '')
  return text === '-0' ? '0' : text
}

/** A size, which must still be more than zero as written. */
function pdfSize(value: number): string {
  const text = pdfNumber(value)
  if (value <= 0 || text === '0') throw new RangeError(`A size in a PDF must be more than zero, not ${value}.`)
  return text
}

function mmToPt(mm: number): number {
  return mm * 72 / 25.4
}

/** The one place that turns mm from the top-left corner into PDF points from the bottom-left corner. */
function pageSpace(pageHeight: number) {
  return {
    point: (x: number, y: number) => `${pdfNumber(mmToPt(x))} ${pdfNumber(mmToPt(pageHeight - y))}`,
    length: (mm: number) => pdfSize(mmToPt(mm)),
  }
}

function pdfAsciiString(value: string): string {
  if (!/^[\x20-\x7e]*$/.test(value)) throw new RangeError(`PDF text must be printable ASCII: ${JSON.stringify(value)}`)
  return '(' + value.replace(/[\\()]/g, character => '\\' + character) + ')'
}

/** Text for the document information, in any language: UTF-16BE after a byte order mark, as hex. */
function pdfUnicodeString(value: string): string {
  const text = '\ufeff' + value.replace(/\p{Surrogate}/gu, '\ufffd')
  let hex = ''
  for (let index = 0; index < text.length; index += 1) hex += text.charCodeAt(index).toString(16).padStart(4, '0')
  return '<' + hex.toUpperCase() + '>'
}

function pageContent(page: PdfPage): string {
  const { point, length } = pageSpace(page.height)
  const images = page.images.map((image, index) =>
    `q ${length(image.width)} 0 0 ${length(image.height)} ${point(image.x, image.y + image.height)} cm /Im${index} Do Q`)
  const lines = page.lines.map(line => {
    const dash = line.dash === undefined ? '[] 0 d' : `[${length(line.dash)}] 0 d`
    return `${length(line.width)} w ${dash} ${point(line.x1, line.y1)} m ${point(line.x2, line.y2)} l S`
  })
  const texts = page.texts.map(text =>
    `BT /F1 ${pdfSize(text.sizePt)} Tf ${point(text.x, text.y)} Td ${pdfAsciiString(text.text)} Tj ET`)
  return [...images, ...lines, ...texts].join('\n')
}

function imageDictionary({ widthPx, heightPx, deflatedRgb }: PdfImage): string {
  if (![widthPx, heightPx].every(size => Number.isSafeInteger(size) && size > 0)) {
    throw new RangeError(`An image in a PDF needs whole pixels, not ${widthPx} × ${heightPx}.`)
  }
  if (deflatedRgb.length === 0) throw new RangeError('An image in a PDF needs pixel data.')
  return `/Type /XObject /Subtype /Image /Width ${widthPx} /Height ${heightPx} /ColorSpace /DeviceRGB ` +
    '/BitsPerComponent 8 /Filter /FlateDecode'
}

/** Collects the file and the byte offset of each object, which the cross-reference table lists. */
function createPdfFile() {
  const parts: Uint8Array[] = []
  const offsets: number[] = []
  let length = 0
  const write = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part
    parts.push(bytes)
    length += bytes.length
  }
  // The comment of bytes over 127 tells programs that move the file that it is binary.
  write('%PDF-1.6\n%')
  write(new Uint8Array([0xe2, 0xe3, 0xcf, 0xd3, 0x0a]))
  return {
    /** Reserves the number of an object, so that others can refer to it before it is written. */
    reserve: () => offsets.push(0),
    object(id: number, dictionary: string, stream?: Uint8Array) {
      offsets[id - 1] = length
      write(`${id} 0 obj\n<< ${dictionary}${stream ? ` /Length ${stream.length}` : ''} >>\n`)
      if (stream) { write('stream\n'); write(stream); write('\nendstream\n') }
      write('endobj\n')
    },
    finish(trailer: string): Uint8Array<ArrayBuffer> {
      const start = length
      // Each entry is exactly 20 bytes, the space before the line feed included.
      const entries = offsets.map(offset => String(offset).padStart(10, '0') + ' 00000 n \n').join('')
      write(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${entries}` +
        `trailer\n<< /Size ${offsets.length + 1} ${trailer} >>\nstartxref\n${start}\n%%EOF\n`)
      const file = new Uint8Array(length)
      let position = 0
      for (const part of parts) { file.set(part, position); position += part.length }
      return file
    },
  }
}

export function writePdf(pages: readonly PdfPage[], title = ''): Uint8Array<ArrayBuffer> {
  if (pages.length === 0) throw new RangeError('A PDF needs at least one page.')
  const file = createPdfFile()
  const catalog = file.reserve(), pageTree = file.reserve(), font = file.reserve(), info = file.reserve()
  const pageIds = pages.map(() => file.reserve())
  // PrintScaling None asks the print dialog to start at 100% instead of fitting the page to the paper.
  file.object(catalog, `/Type /Catalog /Pages ${pageTree} 0 R /ViewerPreferences << /PrintScaling /None >>`)
  file.object(pageTree, `/Type /Pages /Count ${pages.length} /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}]`)
  file.object(font, '/Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding')
  file.object(info, `/Producer ${pdfAsciiString(PRODUCER)}${title === '' ? '' : ` /Title ${pdfUnicodeString(title)}`}`)
  pages.forEach((page, index) => {
    const content = file.reserve(), imageIds = page.images.map(() => file.reserve())
    const xObjects = imageIds.map((id, image) => `/Im${image} ${id} 0 R`).join(' ')
    file.object(pageIds[index], `/Type /Page /Parent ${pageTree} 0 R ` +
      `/MediaBox [0 0 ${pdfSize(mmToPt(page.width))} ${pdfSize(mmToPt(page.height))}] ` +
      `/Resources << /Font << /F1 ${font} 0 R >> /XObject << ${xObjects} >> >> /Contents ${content} 0 R`)
    file.object(content, '', encoder.encode(pageContent(page)))
    page.images.forEach((image, position) => file.object(imageIds[position], imageDictionary(image), image.deflatedRgb))
  })
  return file.finish(`/Root ${catalog} 0 R /Info ${info} 0 R`)
}
